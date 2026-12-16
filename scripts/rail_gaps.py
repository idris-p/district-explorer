"""Fill missing OSM train routes using scheduled passenger calls and connected track."""
from collections import Counter, defaultdict
import csv
import heapq
import io
from math import hypot
import zipfile


def passenger_pairs(feed, operators):
    routes = {route: op["id"] for op in operators for route in op["routes"]}
    pairs = defaultdict(Counter)
    with zipfile.ZipFile(feed) as archive:
        def rows(name):
            with archive.open(name+".txt") as raw:
                yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))

        stops = {s["stop_id"]: s for s in rows("stops")}
        trips = {t["trip_id"]: routes[t["route_id"]] for t in rows("trips") if t["route_id"] in routes}
        previous = {}
        for call in rows("stop_times"):
            trip = call["trip_id"]
            if trip not in trips or call["pickup_type"] == call["drop_off_type"] == "1":
                continue
            stop = stops[call["stop_id"]]
            code = stop["parent_station"] or stop["stop_id"]
            if not stops[code]["stop_url"]:
                continue
            if trip in previous and previous[trip] != code:
                pairs[trips[trip]][tuple(sorted((previous[trip],code)))] += 1
            previous[trip] = code
    return stops, pairs


def distance(a, b):
    return hypot((a[0]-b[0])*66000, (a[1]-b[1])*111200)


def complete_routes(feed, operators, tracks, coords, mapped):
    stops, pairs = passenger_pairs(feed, operators)
    # Index track nodes near stations only. A terminus may have several platforms
    # on different lines, so use multiple candidates at either end of a journey.
    stations = {s for links in pairs.values() for pair in links for s in pair}
    nearby = defaultdict(list)
    def cell(x, y):
        return int(x*90), int(y*150)
    for code in sorted(stations):
        point = float(stops[code]["stop_lon"]), float(stops[code]["stop_lat"])
        x,y = cell(*point)
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                nearby[x+dx,y+dy].append((code,point))
    candidates = defaultdict(dict)
    for n,point in coords.items():
        for code,station in nearby.get(cell(*point), ()):
            length = distance(point,station)
            if length < 650:
                candidates[code][n] = length

    missing = defaultdict(list)
    for op, links in pairs.items():
        covered = {n for w in mapped[op] for n in tracks[w]}
        neighbours = defaultdict(Counter)
        for (a,b),count in links.items():
            neighbours[a][b] += count
            neighbours[b][a] += count
        for code, others in neighbours.items():
            if not any(n in covered and d < 350 for n,d in candidates[code].items()):
                for other,count in others.most_common(3):
                    if count >= max(others.values())*.05:
                        missing[op].append(tuple(sorted((code,other))))

    # Contract intermediate geometry vertices. Only junctions, endpoints and
    # potential station connections are needed during the shortest path search.
    cuts = {n for links in missing.values() for pair in links for s in pair for n in candidates[s]}
    seen = set()
    for nodes in tracks.values():
        cuts.update(seen.intersection(nodes))
        seen.update(nodes)
    del seen
    graph = defaultdict(list)
    for way,nodes in tracks.items():
        start, length = 0, 0
        for end in range(1,len(nodes)):
            length += distance(coords[nodes[end-1]],coords[nodes[end]])
            if end == len(nodes)-1 or nodes[end] in cuts:
                a,b = nodes[start],nodes[end]
                edge = (way,start,end)
                graph[a].append((b,length,edge))
                graph[b].append((a,length,edge))
                start, length = end, 0

    extra, audit = defaultdict(list), defaultdict(list)
    for op, links in sorted(missing.items()):
        added = set()
        for a,b in sorted(set(links)):
            path = route(graph,candidates[a],candidates[b],mapped[op])
            names = [stops[s]["stop_name"] for s in (a,b)]
            if not path:
                print("No connected track:",op,names)
                continue
            audit[op].append(names)
            added.update(edge for edge in path if edge[0] not in mapped[op])
        for way,start,end in sorted(added):
            extra[op].append([coords[n] for n in tracks[way][start:end+1]])
        print(op,len(audit[op]),"inferred connections,",len(extra[op]),"track sections")
    return extra,audit


def route(graph, origins, destinations, mapped):
    """Prefer mapped operator tracks and penalise distant station matches."""
    queue = [(d*4,n) for n,d in origins.items()]
    heapq.heapify(queue)
    costs = {n:d*4 for n,d in origins.items()}
    parent = {}
    best, target = float("inf"), None
    while queue:
        cost,n = heapq.heappop(queue)
        if cost >= best:
            break
        if cost > costs[n]:
            continue
        if n in destinations and cost+destinations[n]*4 < best:
            best,target = cost+destinations[n]*4,n
        for other,length,edge in graph[n]:
            new = cost + length*(.85 if edge[0] in mapped else 1)
            if new < costs.get(other,float("inf")):
                costs[other] = new
                parent[other] = n,edge
                heapq.heappush(queue,(new,other))
    path = []
    while target in parent:
        target,edge = parent[target]
        path.append(edge)
    return path
