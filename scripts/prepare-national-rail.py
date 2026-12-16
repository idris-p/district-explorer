"""Export mapped passenger track across Great Britain for each listed rail operator."""
import argparse
from collections import defaultdict
import hashlib
import json
from rail_gaps import complete_routes
import subprocess
from pathlib import Path
import osmium

parser = argparse.ArgumentParser()
parser.add_argument("pbf", type=Path)
parser.add_argument("--output", type=Path, default=Path("public/data"))
parser.add_argument("--feed",type=Path,default=Path(".data-temp/station-inputs/rail.zip"))
args = parser.parse_args()
timestamp = osmium.io.Reader(str(args.pbf),osmium.osm.NOTHING).header().get("osmosis_replication_timestamp")
if not timestamp:
    raise ValueError("Expected a dated Geofabrik Great Britain extract")
snapshot = timestamp[2:10].replace("-","")
operators = json.loads(Path("data-sources/national-rail-operators.json").read_bytes())
aliases = {name.casefold(): op["id"] for op in operators for name in [op["name"], *op.get("aliases", [])]}
def identify(tags):
    for value in (tags.get("brand"), tags.get("name", "").split(":")[0], tags.get("operator")):
        if value and value.casefold() in aliases:
            return aliases[value.casefold()]
    if "luton dart" in tags.get("name", "").casefold():
        return "luton-dart"

def entities(kind, ids=None):
    reader = osmium.FileProcessor(str(args.pbf), kind)
    return reader if ids is None else reader.with_filter(osmium.filter.IdFilter(ids))

relations = []
for r in entities(osmium.osm.RELATION):
    if r.tags.get("type") != "route" or r.tags.get("route") not in ("train","light_rail","monorail","funicular"):
        continue
    op = identify(r.tags)
    if not op:
        continue
    members = {m.ref for m in r.members if m.type=="w" and m.role in ("","forward","backward","route")}
    if members:
        relations.append((op,r.id,r.tags.get("name",""),members))
wanted = set().union(*(r[3] for r in relations))
tracks = {}
for w in entities(osmium.osm.WAY).with_filter(osmium.filter.KeyFilter("railway")):
    kind = w.tags["railway"]
    if w.id in wanted:
        if kind not in ("rail","light_rail","subway","funicular","monorail","narrow_gauge"):
            continue
    elif (kind!="rail" or w.tags.get("service") in ("yard","siding","spur") or
          w.tags.get("usage") in ("industrial","military","tourism","test")):
        continue
    tracks[w.id] = [n.ref for n in w.nodes]
node_ids = {n for nodes in tracks.values() for n in nodes}
coords = {n.id:(round(n.lon,6),round(n.lat,6)) for n in entities(osmium.osm.NODE,node_ids)}
by_operator = defaultdict(set)
audit = defaultdict(list)
for op,rid,name,members in relations:
    ways = members.intersection(tracks)
    if ways:
        by_operator[op].update(ways)
        audit[op].append({"id":rid,"name":name})
extra, inferred = complete_routes(args.feed,operators,tracks,coords,by_operator)
features, index = [], []
for op in operators:
    ways = by_operator[op["id"]]
    if not ways and not extra[op["id"]]:
        raise ValueError("Missing passenger track geometry for "+op["name"])
    lines = [[coords[n] for n in tracks[w]] for w in sorted(ways)]
    lines.extend(extra[op["id"]])
    props = {"id":"national-rail:"+op["id"], "name":op["name"], "colour":op["colour"]}
    xs,ys = zip(*(p for line in lines for p in line))
    index.append({**props,"bounds":[min(xs),min(ys),max(xs),max(ys)]})
    features.append({"type":"Feature","properties":props,"geometry":{"type":"MultiLineString","coordinates":lines}})
    print(op["name"],len(audit[op["id"]]),"routes,",len(ways),"ways")
args.output.mkdir(parents=True,exist_ok=True)
def write(name,value):
    (args.output/name).write_text(json.dumps(value,separators=(",",":"),ensure_ascii=False),encoding="utf8")
write("national-rail.geojson",{"type":"FeatureCollection","features":features})
write("national-rail-index.json",index)
with args.pbf.open("rb") as f:
    digest = hashlib.file_digest(f,"sha256").hexdigest()
write("national-rail-sources.json",{"scope":"full","sourceUrl":f"https://download.geofabrik.de/europe/great-britain/great-britain-{snapshot}.osm.pbf","sha256":digest,"input":args.pbf.name,"relations":audit,
      "feedSha256":hashlib.sha256(args.feed.read_bytes()).hexdigest(),"inferredStationPairs":inferred})
if args.output.resolve() == Path("public/data").resolve():
    subprocess.run(["node", "scripts/prepare-rail-corridors.mjs"], check=True)
