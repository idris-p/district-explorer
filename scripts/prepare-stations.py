"""Build mode-specific station points from cached TfL line stops and a pinned GB Transit feed."""
import csv
import hashlib
import io
import json
from math import dist, cos, radians
import re
import sys
from urllib.request import urlretrieve
from datetime import date
import zipfile
from collections import defaultdict
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv)>1 else Path(".data-temp/station-inputs")
root.mkdir(parents=True,exist_ok=True)
rail_url = "https://github.com/planarnetwork/gb-transit/releases/download/feed-2026-12-02/gtfs-national-rail-only.zip"
lines = {
    "tube": "bakerloo central circle district hammersmith-city jubilee metropolitan northern piccadilly victoria waterloo-city",
    "overground": "liberty lioness mildmay suffragette weaver windrush",
    "tfl": "elizabeth dlr tram",
}
catalogue = json.loads(Path("data-sources/national-rail-operators.json").read_bytes())
operators = {route: op["id"] for op in catalogue for route in op["routes"]}
if len(operators) != sum(len(op["routes"]) for op in catalogue):
    raise ValueError("Rail route assigned to multiple operators")
stations, hubs, inputs = {}, {}, {}
def record(mode, code, name, point, service):
    key = "station:"+mode+":"+code
    row = stations.setdefault(key, dict(id=key,mode=mode,code=code,name=name,point=point,services=[]))
    if service and service not in row["services"]:
        row["services"].append(service)

def source(filename,url):
    path = root / filename
    if not path.exists():
        temp = path.with_suffix(".part")
        urlretrieve(url,temp)
        temp.replace(path)
    inputs[url] = hashlib.sha256(path.read_bytes()).hexdigest()
    return path

for family, members in lines.items():
    for line in members.split():
        rows = json.loads(source(line+".json","https://api.tfl.gov.uk/Line/"+line+"/StopPoints").read_bytes())
        for r in sorted(rows,key=lambda r:r["id"]!=r.get("stationNaptan")):
            code = r.get("stationNaptan") or r["id"]
            if r.get("hubNaptanCode"):
                hubs[code] = r["hubNaptanCode"]
            name = re.sub(r" (?:Underground Station|Rail Station|DLR Station|Tram Stop)$","",r["commonName"],flags=re.I)
            record(line if family=="tfl" else family,code,name,[r["lon"],r["lat"]],family+":"+line)

with zipfile.ZipFile(source("rail.zip",rail_url)) as archive:
    def rows(table):
        with archive.open(table+".txt") as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig"))
    services = {}
    for route in rows("routes"):
        rid = route["route_id"]
        line = route["route_short_name"].lower()
        if route["route_type"] != "2":
            continue
        if rid == "XR":
            services[rid] = ("elizabeth", "tfl:elizabeth")
        elif rid in operators:
            services[rid] = ("rail", "national-rail:"+operators[rid])
        elif route["agency_id"] == "=LO" and line in lines["overground"].split():
            services[rid] = ("overground", "overground:"+line)
        else:
            raise ValueError("Unmapped National Rail route "+rid)
    if operators.keys() - services.keys():
        raise ValueError("Missing train routes: "+str(operators.keys()-services.keys()))
    trips = {r["trip_id"]:services[r["route_id"]] for r in rows("trips") if r["route_id"] in services}
    hub_points = defaultdict(list)
    for station in stations.values():
        if station["code"] in hubs:
            hub_points[hubs[station["code"]]].append(station["point"])
    stops = {r["stop_id"]:r for r in rows("stops")}
    calls = defaultdict(set)
    scheduled = set()
    for r in rows("stop_times"):
        op = trips.get(r["trip_id"])
        if op and (r["pickup_type"]!="1" or r["drop_off_type"]!="1"):
            stop = stops[r["stop_id"]]
            scheduled.add(stop["parent_station"] or stop["stop_id"])
            if op[0] != "elizabeth": # Already populated from TfL stop points.
                calls[r["stop_id"]].add(op)
    # Only use the directory fallback for stations with no scheduled train calls.
    # TfL-only calls must not create a second marker under National Rail.
    # Exclude hoverports, the heritage railway and the separate Eurostar terminal.
    excluded = {"910GRYDEHOV","910GSSEACLE","910GKDRMSVR","910GSTPANCI"}
    for code,r in stops.items():
        if (r["location_type"]=="1" and code not in scheduled and code not in excluded and
                r["stop_url"].startswith("https://www.nationalrail.co.uk/stations/")):
            calls[code].add(("rail",None))
    for stop, ops in sorted(calls.items()):
        r = stops[stop]
        while r["parent_station"]:
            r = stops[r["parent_station"]]
        code = r["stop_id"]
        if code in {"910GCATZQGD","910GCATZQGO"}: # GWR test origin and destination
            continue
        lon, lat = float(r["stop_lon"]), float(r["stop_lat"])
        for mode, service in ops:
            name = r["stop_name"]
            record(mode,code,name.title() if name.isupper() else name,[lon,lat],service)
        # CRS and TfL hub suffixes can coincide across the country. Require a local match.
        candidate = "HUB"+r["stop_code"]
        if any(dist((0,0), ((x-lon)*cos(radians(lat)), y-lat))*111320 <= 800
               for x,y in hub_points.get(candidate, [])):
            hubs.setdefault(code,candidate)

# TfL can return multiple station records for the same mode at one named hub.
grouped = defaultdict(list)
for row in stations.values():
    grouped[(row["mode"], hubs.get(row["code"],row["code"]))].append(row)
features = []
for (mode,hub), members in grouped.items():
    row = min(members,key=lambda r:(len(r["name"]),r["id"]))
    name = row["name"].split(" (")[0] if len(members)>1 else row["name"]
    props = dict(id="station:"+mode+":"+hub,mode=mode,name=name,interchange=hub,
                 services=sorted({service for member in members for service in member["services"]}))
    point = [sum(r["point"][i] for r in members)/len(members) for i in range(2)]
    features.append(dict(type="Feature",geometry=dict(type="Point",coordinates=point),properties=props))
features.sort(key=lambda f:(f["properties"]["name"].casefold(),f["properties"]["id"]))
def write(name,obj):
    Path("public/data/"+name).write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":")),encoding="utf8")
write("stations.geojson",dict(type="FeatureCollection",features=features))
write("station-sources.json",dict(preparedOn=date.today().isoformat(),railRelease="feed-2026-12-02",inputs=inputs))
print(len(features),"station points")
