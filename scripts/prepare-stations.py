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
from collections import Counter, defaultdict
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1]!="--endpoints-only" else Path(".data-temp/station-inputs")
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
    # First and last passenger calls of each train, independent of CSV row order.
    termini = {}
    scheduled = set()
    for r in rows("stop_times"):
        op = trips.get(r["trip_id"])
        if op and (r["pickup_type"]!="1" or r["drop_off_type"]!="1"):
            stop = stops[r["stop_id"]]
            seq = int(r["stop_sequence"])
            ends = termini.setdefault(r["trip_id"], [None, None])
            if r["pickup_type"] != "1" and (ends[0] is None or seq < ends[0][0]):
                ends[0] = (seq, r["stop_id"])
            if r["drop_off_type"] != "1" and (ends[1] is None or seq > ends[1][0]):
                ends[1] = (seq, r["stop_id"])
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

# Some TfL hubs use a different suffix from the rail code, or have no hub
# code at all. Match after assigning IDs so selection remains mode-specific.
by_name = defaultdict(list)
hub_modes = defaultdict(set)
for feature in features:
    props = feature["properties"]
    key = "".join(c for c in props["name"].casefold() if c.isalnum())
    if key:
        by_name[key].append(feature)
    hub_modes[props["interchange"]].add(props["mode"])

for matches in by_name.values():
    # Prefer existing groups, then TfL hubs and standalone TfL points.
    def priority(f):
        p = f["properties"]
        hub = p["interchange"]
        return (len(hub_modes[hub]) == 1, p["mode"] == "rail", not hub.startswith("HUB"), p["id"])

    anchors = []
    for feature in sorted(matches, key=priority):
        props = feature["properties"]
        hub = props["interchange"]
        lon, lat = feature["geometry"]["coordinates"]
        candidates = set()
        if len(hub_modes[hub]) == 1:
            for target, (x, y) in anchors:
                if props["mode"] in hub_modes[target]:
                    continue
                if dist((0,0), ((x-lon)*cos(radians(lat)), y-lat))*111320 <= 200:
                    candidates.add(target)
        if len(candidates) == 1:
            target = candidates.pop()
            props["interchange"] = target
            hub_modes[target].add(props["mode"])
        else:
            anchors.append((hub, (lon, lat)))

def write(name,obj):
    Path("public/data/"+name).write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":")),encoding="utf8")

# Use actual passenger termini, never the arbitrary cuts between track segments.
endpoints = defaultdict(set)
for trip, (first,last) in termini.items():
    if not first or not last or first[0] >= last[0]:
        continue
    for _, code in (first,last):
        stop = stops[code]
        while stop["parent_station"]:
            stop = stops[stop["parent_station"]]
        if stop["stop_id"] not in {"910GCATZQGD","910GCATZQGO"}:
            endpoints[trips[trip][1]].add((float(stop["stop_lon"]),float(stop["stop_lat"])))

def geometry(file):
    return json.loads(Path("public/data/"+file+".geojson").read_bytes())["features"]

# Named terminals of the mapped TfL service patterns without GB rail trips.
names = {
    "tfl:dlr": {"Bank","Beckton","Canary Wharf","Lewisham","Stratford","Stratford International","Tower Gateway","Woolwich Arsenal"},
    "tfl:tram": {"Beckenham Junction","Elmers End","New Addington","Wimbledon","West Croydon"},
}
for feature in geometry("underground"):
    props = feature["properties"]
    for direction in props["directions"]:
        names.setdefault(props["id"],set()).update([direction["from"], direction["to"]])
for service, destinations in names.items():
    for name in destinations:
        label = "Edgware Road (Circle Line)" if name=="Edgware Road" else name
        matches = [f for f in features if service in f["properties"]["services"] and f["properties"]["name"]==label]
        if len(matches)!=1:
            raise ValueError((service,name,len(matches)))
        endpoints[service].add(tuple(matches[0]["geometry"]["coordinates"]))
# These two unbranched shuttles have no scheduled passenger calls in the feed.
for file, service in [("tfl-modes","tfl:london-cable-car"),("national-rail","national-rail:luton-dart")]:
    degree=Counter(tuple(point) for f in geometry(file) if f["properties"]["id"]==service
                   for line in f["geometry"]["coordinates"] for point in (line[0],line[-1]))
    if list(degree.values()).count(1)!=2 or max(degree.values())>2:
        raise ValueError("Check shuttle geometry for "+service)
    endpoints[service].update(p for p,n in degree.items() if n==1)
write("rail-endpoints.geojson",dict(type="FeatureCollection",features=[
    dict(type="Feature",properties=dict(id=service),geometry=dict(type="Point",coordinates=point))
    for service in sorted(endpoints) for point in sorted(endpoints[service])
]))
if "--endpoints-only" in sys.argv:
    sys.exit()
write("stations.geojson",dict(type="FeatureCollection",features=features))
write("station-sources.json",dict(preparedOn=date.today().isoformat(),railRelease="feed-2026-12-02",inputs=inputs))
print(len(features),"station points")
