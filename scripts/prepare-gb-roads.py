"""Build on-demand road tiles outside the existing London road tiles."""
from collections import defaultdict
from contextlib import ExitStack
import gzip
import json
import math
from multiprocessing import Process
from pathlib import Path
import pickle
import sys
import tempfile
import zlib

import osmium
from shapely.geometry import LineString, shape
from shapely.ops import unary_union
from shapely.prepared import prep

data = Path("public/data")
counties = json.loads((data/"counties.geojson").read_bytes())["features"]
london = unary_union([shape(f["geometry"]) for f in counties
                      if f["properties"]["id"] in ("county:greater-london","county:city-of-london")])
region = prep(london)
west,south,east,north = london.bounds
classes = set("motorway trunk primary secondary tertiary residential unclassified living_street service pedestrian road busway bus_guideway track".split())
classes.update(k+"_link" for k in ("motorway","trunk","primary","secondary","tertiary"))


def partition(pbf, work):
    # Connected ways must use the same bucket, even across tile boundaries.
    with ExitStack() as stack:
        files = [stack.enter_context((work/str(i)).open("wb")) for i in range(128)]
        ways = osmium.FileProcessor(pbf).with_locations("sparse_file_array,"+str(work/"nodes"))
        ways.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        ways.with_filter(osmium.filter.KeyFilter("highway"))
        count = 0
        for way in ways:
            if way.tags["highway"] not in classes or way.tags.get("area") == "yes":
                continue
            nodes = [(n.ref,n.lon,n.lat) for n in way.nodes if n.location.valid()]
            if len(nodes)<2:
                continue
            refs,xs,ys = zip(*nodes)
            pieces = [list(zip(xs,ys))]
            if min(xs)<=east and max(xs)>=west and min(ys)<=north and max(ys)>=south:
                line = LineString(pieces[0])
                if region.covers(line):
                    continue
                if region.intersects(line):
                    clipped = line.difference(london)
                    pieces = [list(g.coords) for g in getattr(clipped,"geoms",[clipped])
                              if g.geom_type=="LineString" and g.length]
                    refs = [n for n,x,y in nodes if any((x,y) in piece for piece in pieces)]
            name = way.tags.get("name") or way.tags.get("ref")
            bucket = zlib.crc32(name.encode()) if name else way.id
            pickle.dump((way.id,name,refs if name else (),pieces),files[bucket%len(files)])
            count += 1
            if count%500000==0:
                print(count,"ways",flush=True)
    print(count,"ways extracted",flush=True)


def groups(path):
    parents,owners,parts = {},{},{}
    def root(i):
        while i!=parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i
    with path.open("rb") as src:
        while True:
            try:
                i,name,refs,pieces = pickle.load(src)
            except EOFError:
                break
            parents[i] = i
            parts[i] = name,pieces
            for ref in refs:
                a,b = root(i),root(owners.setdefault((name,ref),i))
                parents[max(a,b)] = min(a,b)
    merged = defaultdict(list)
    for i,(_,pieces) in parts.items():
        merged[root(i)].extend(pieces)
    for i,pieces in merged.items():
        yield i,parts[i][0],pieces


def encode(line):
    # Signed longitude/latitude deltas in millionths of a degree.
    out = bytearray()
    last = [0,0]
    for point in line:
        for axis,value in enumerate(point):
            q = round(value*1000000)
            delta = q-last[axis]
            last[axis] = q
            n = 2*delta if delta>=0 else -2*delta-1
            while n>=32:
                out.append(95+(n&31))
                n >>= 5
            out.append(63+n)
    return out.decode("ascii")


def cells(line):
    # Pad zoom-11 cells for a six-pixel pick radius at zoom 12.
    prev = None
    for lon,lat in line:
        x = (lon+180)/360*2048
        y = (1-math.asinh(math.tan(math.radians(lat)))/math.pi)*1024
        if prev:
            u,v = prev
            for col in range(math.floor(min(x,u)-.006),math.floor(max(x,u)+.006)+1):
                for row in range(math.floor(min(y,v)-.006),math.floor(max(y,v)+.006)+1):
                    yield (col,row)
        prev = x,y


def export(work,dest):
    tiles = defaultdict(bytearray)
    for i in range(128):
        for ident,name,pieces in groups(work/str(i)):
            keys = {key for line in pieces for key in cells(line)}
            payload = json.dumps([ident,name,[encode(line) for line in pieces]],ensure_ascii=False,separators=(",",":")).encode()
            for key in keys:
                if tiles[key]:
                    tiles[key].append(44)
                tiles[key].extend(payload)
    dest.mkdir(parents=True,exist_ok=True)
    for (x,y),payload in tiles.items():
        (dest/f"{x}-{y}.json.gz").write_bytes(gzip.compress(b"["+payload+b"]",compresslevel=6,mtime=0))
    (dest/"index.json").write_text(json.dumps(sorted(f"{x}-{y}" for x,y in tiles)))
    print(len(tiles),"tiles")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf")
    parser.add_argument("--output",type=Path,default=data/"roads-gb")
    args = parser.parse_args()
    Path(".data-temp").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=".data-temp") as folder:
        # On Windows the osmium file mapping stays open until its process exits.
        worker = Process(target=partition,args=(args.pbf,Path(folder)))
        worker.start()
        worker.join()
        if worker.exitcode:
            raise SystemExit(worker.exitcode)
        export(Path(folder),args.output)
