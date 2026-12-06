"""Build the bus stop catalogue using the same iBus release and contracts as bus routes."""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

DATA = Path("public/data")
CACHE = Path(".data-temp")
source = json.loads((DATA / "bus-sources.json").read_text())
version = source["version"]
base = f"https://ibus.data.tfl.gov.uk/Base_Version_{version}"


def archive(path, filename):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".part")
        urllib.request.urlretrieve(f"{base}/{filename}_{version}.zip", temp)
        temp.replace(path)
    return ZipFile(path)


points = {}
by_index = {}
source_stands = set()
continuing_stops = set()
with archive(CACHE / "Stop_Point.zip", "Stop_Point") as z:
    root = ET.fromstring(z.read(z.namelist()[0]))
    assert root.findtext("Base_Version") == version
    for row in root.findall("Stop_Point"):
        code = row.findtext("NaPTAN_Code") or row.findtext("Stop_Code_LBSL")
        kind = row.findtext("Stop_Type")
        name = row.findtext("Stop_Name")
        lon, lat = row.findtext("Location_Longitude"), row.findtext("Location_Latitude")
        if not all((code, name, lon, lat)):
            continue
        # Operational pier records can be untyped or classified as stands.
        if code.startswith("PIER") or re.search(r"\briver\s*boat\s+stands?\b|\bferry pier$", name.strip(), re.I) and kind in {"", None, "STBE", "STBS"}:
            continue
        named_stand = not kind and re.search(r"\bstands?\b", name, re.IGNORECASE)
        stand = kind in {"STBS", "STBE"} or named_stand
        if not stand and kind not in {"STBC", "STBR", "STSS", "STZZ", "STDL", "STDJ"}:
            continue
        position = [float(lon), float(lat)]
        if not (-2 < position[0] < 2 and 50 < position[1] < 53):
            continue
        letter, towards = row.findtext("Point_Letter"), row.findtext("Towards")
        name = re.sub(r"(/\s*)the\b", r"\1The", name.strip())
        label = name
        if letter:
            label += f" (Stop {letter})"
        elif towards:
            label += f" (towards {towards})"
        key = "bus-stop:" + code
        by_index[row.attrib["aStop_Point_Idx"]] = key
        if key not in points:
            if stand:
                source_stands.add(key)
            points[key] = dict(id=key, name=label, coordinates=position, services=set())

            points[key]["stopName"] = name
            if letter:
                points[key]["pointLetter"] = letter.strip()
            if towards:
                points[key]["towards"] = towards.strip()

# TfL Bus Service Guide and published Night Tube weekend services.
weekend = set("34 114 132 145 154 183 296 307 319 E1 H32 H37 W3 W7".split())
for route in source["routes"]:
    number = route["id"].split(":")[1].upper()
    for contract in sorted({run["contract"] for run in route["runs"]}):
        with archive(CACHE / "bus-patterns" / f"{contract}.zip", f"Pattern_data_{contract}") as z:
            def records(entity):
                root = ET.fromstring(z.read(f"{entity}_{contract}_{version}.xml"))
                assert root.findtext("Base_Version") == version
                return root.findall(entity)
            patterns = {p.attrib["aPattern_Idx"]: p.findtext("Type") for p in records("Pattern")}
            calls = records("Stop_In_Pattern")
            last_sequence = {}
            for call in calls:
                pattern_id = call.attrib["aPattern_Idx"]
                sequence = int(call.findtext("Sequence_No"))
                last_sequence[pattern_id] = max(sequence, last_sequence.get(pattern_id, sequence))
            for call in calls:
                point = points.get(by_index.get(call.attrib["aStop_Point_Idx"]))
                pattern_id = call.attrib["aPattern_Idx"]
                pattern = patterns[pattern_id]
                if point and (pattern == "1" or (pattern == "4" and point["id"] in source_stands)):
                    point["services"].add(route["id"])
                    if pattern == "1" and int(call.findtext("Sequence_No")) < last_sequence[pattern_id]:
                        if contract == "N" + number:
                            point.setdefault("serviceHours", {})[route["id"]] = "daily"
                        elif number in weekend:
                            point.setdefault("serviceHours", {})[route["id"]] = "weekend"
                        continuing_stops.add(point["id"])

result = []
for point in points.values():
    if point["services"] or point["id"] in source_stands:
        point["services"] = sorted(point["services"])
        point["type"] = "Bus stop" if point["id"] in continuing_stops else "Bus stand"
        result.append(point)
result.sort(key=lambda p: (p["name"].casefold(), p["id"]))
(DATA / "bus-stops.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
print(len(result), "bus stops and stands")
