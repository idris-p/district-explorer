"""Extract the bus-accessible OSM network near the original TfL observations."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import osmium

parser = argparse.ArgumentParser()
parser.add_argument("trace", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("extracts", nargs="+", type=Path)
args = parser.parse_args()
cells = set()
for feature in json.loads(args.trace.read_bytes())["features"]:
    for x, y in feature["geometry"]["coordinates"]:
        i, j = int((x + 180) * 200), int(y * 200)
        cells.update((i + dx, j + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1))

roads = set("motorway trunk primary secondary tertiary unclassified residential living_street service road busway bus_guideway".split())
roads.update(k + "_link" for k in ("motorway", "trunk", "primary", "secondary", "tertiary"))
forbidden = {"no", "private", "agricultural", "forestry"}
def permitted(tags, direction):
    for key in ("bus", "psv", "motor_vehicle", "vehicle", "access"):
        value = tags.get(key + ":" + direction, tags.get(key))
        if value:
            return value not in forbidden
    return True

seen, restrictions = set(), {}
with gzip.open(args.output, "wt", encoding="utf8") as output:
    def emit(row):
        output.write(json.dumps(row, separators=(",", ":")) + "\n")
    hashes = {}
    for source in sorted(args.extracts):
        with source.open("rb") as f:
            hashes[source.name] = hashlib.file_digest(f, "sha256").hexdigest()
        processor = osmium.FileProcessor(str(source)).with_locations().with_filter(osmium.filter.KeyFilter("highway", "restriction", "restriction:bus", "restriction:psv"))
        for obj in processor:
            if obj.is_relation():
                t = obj.tags
                rule = t.get("restriction:bus", t.get("restriction:psv", t.get("restriction")))
                if not rule or {"bus", "psv"}.intersection(t.get("except", "").split(";")):
                    continue
                members = [(m.role, m.type, m.ref) for m in obj.members]
                restrictions[obj.id] = [rule, members]
                continue
            if not obj.is_way() or obj.id in seen:
                continue
            t = obj.tags
            if t.get("highway") not in roads and t.get("bus", t.get("psv")) not in ("yes", "designated"):
                continue
            coords = [(n.ref, n.lon, n.lat) for n in obj.nodes if n.location.valid()]
            if len(coords) != len(obj.nodes) or len(coords) < 2 or not any((int((x+180)*200), int(y*200)) in cells for _, x, y in coords):
                continue
            seen.add(obj.id)
            default = "yes" if t.get("junction") == "roundabout" or t.get("highway") == "motorway" else "no"
            one = t.get("oneway:bus", t.get("oneway:psv", t.get("oneway", default)))
            reverse_lane = any("opposite" in t.get(k, "") for k in ("busway", "busway:left", "busway:right"))
            forward = permitted(t, "forward") and one != "-1"
            backward = permitted(t, "backward") and (one not in ("yes", "1", "true") or reverse_lane)
            if forward or backward:
                emit(["w", obj.id, forward, backward, coords])
    for rule, members in restrictions.values():
        if all(ref in seen for _, typ, ref in members if typ == "w"):
            emit(["r", rule, members])
    emit(["sources", hashes])
