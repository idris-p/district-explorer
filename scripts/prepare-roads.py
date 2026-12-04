"""Build gzip-compressed zoom-14 GeoJSON road tiles (pyosmium and Shapely)."""
import gzip
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import osmium
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union
from shapely.prepared import prep

data = Path("public/data")
counties = json.loads((data / "counties.geojson").read_bytes())["features"]
boundary = unary_union([shape(f["geometry"]) for f in counties if f["properties"]["id"] in
                        ("county:greater-london", "county:city-of-london")])
region = prep(boundary)
classes = set("motorway trunk primary secondary tertiary residential unclassified living_street service pedestrian road busway bus_guideway".split())
classes.update(k + "_link" for k in ("motorway", "trunk", "primary", "secondary", "tertiary"))
parents, owners, parts = {}, {}, {}


def root(i):
    while i != parents[i]:
        parents[i] = parents[parents[i]]
        i = parents[i]
    return i


for way in osmium.FileProcessor(sys.argv[1]).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)):
    if way.tags.get("highway") not in classes or way.tags.get("area") == "yes":
        continue
    nodes = [(n.ref, n.lon, n.lat) for n in way.nodes if n.location.valid()]
    if len(nodes) < 2:
        continue
    line = LineString([(x, y) for _, x, y in nodes])
    if not region.intersects(line):
        continue
    inside = region.covers(line)
    clipped = line if inside else line.intersection(boundary)
    pieces = [list(g.coords) for g in getattr(clipped, "geoms", [clipped]) if g.geom_type == "LineString" and g.length]
    if not pieces:
        continue
    i = way.id
    name = way.tags.get("name") or way.tags.get("ref")
    parents[i] = i
    parts[i] = (name or "Unnamed road", pieces)
    if name:
        for ref, x, y in nodes:
            if inside or region.covers(Point(x, y)):
                a, b = root(i), root(owners.setdefault((name, ref), i))
                parents[max(a, b)] = min(a, b)

groups = defaultdict(list)
for i, (_, pieces) in parts.items():
    groups[root(i)].extend(pieces)


def tile(x, y):
    return (x + 180) / 360 * 16384, (1 - math.asinh(math.tan(math.radians(y))) / math.pi) * 8192


tiles = defaultdict(list)
for i, pieces in groups.items():
    cells = set()
    for line in pieces:
        for a, b in zip(line, line[1:]):
            x, y = tile(*a)
            u, v = tile(*b)
            # Pad for the six-pixel pick radius at the minimum interactive zoom.
            for col in range(math.floor(min(x, u)-.004), math.floor(max(x, u)+.004)+1):
                for row in range(math.floor(min(y, v)-.004), math.floor(max(y, v)+.004)+1):
                    cells.add((col, row))
    feature = {"type":"Feature","properties":{"id":i,"name":parts[i][0]},
               "geometry":{"type":"MultiLineString","coordinates":pieces}}
    for cell in cells:
        tiles[cell].append(feature)
dest = data / "roads"
dest.mkdir(exist_ok=True)
for (x, y), features in tiles.items():
    payload = json.dumps({"type":"FeatureCollection","features":features}, separators=(",", ":"), ensure_ascii=False)
    (dest / f"{x}-{y}.json.gz").write_bytes(gzip.compress(payload.encode(), compresslevel=6, mtime=0))
(dest / "index.json").write_text(json.dumps(sorted(f"{x}-{y}" for x, y in tiles)))
print(len(groups), "roads in", len(tiles), "tiles")
