"""Regenerate postcode repair patches with Shapely 2.1+ and pyosmium.
Inputs: cleaned district bundle, dissolved coverage, regional OSM PBF files.
Run before applying the patches (see data-sources/sources.md).
"""
import hashlib
import json
import math
import sys
from pathlib import Path

import osmium
import shapely as sh
from shapely import affinity
from shapely.geometry import Point, Polygon, MultiPoint, mapping, shape

data, coverage, *extracts = sys.argv[1:]
if not extracts:
    raise ValueError("Supply OSM extracts covering the postcode dataset")
features = json.loads(Path(data).read_bytes())["features"]
codes = [f["properties"]["code"] for f in features]
regions = [sh.make_valid(shape(f["geometry"])) for f in features]
index = sh.STRtree(regions)
gaps = []
corners = []
def visible_square(ring):
    """Fit to a surviving side instead of letting a thin spur set the bounds."""
    points = list(ring.simplify(.25).exterior.coords)
    vertices = MultiPoint(points)
    for a,b in zip(points,points[1:]):
        dx,dy = b[0]-a[0],b[1]-a[1]
        side = math.hypot(dx,dy)
        if not 4 <= side <= 16:
            continue
        for sign in (-1,1):
            ox,oy = -dy*sign,dx*sign
            proposed = [a,b,(b[0]+ox,b[1]+oy),(a[0]+ox,a[1]+oy)]
            n = sum(vertices.distance(Point(p)) <= .65 for p in proposed)
            if n < 3:
                continue
            shared = Polygon(proposed).intersection(ring).area
            if shared >= .65*side**2 and shared >= .85*ring.area:
                return n
    return 0

# Small Web Mercator squares may be rotated; use local ground metres.
for polygon in sh.get_parts(shape(json.loads(Path(coverage).read_bytes())["features"][0]["geometry"])):
    for ring in polygon.interiors:
        gap = Polygon(ring)
        x, y = gap.centroid.coords[0]
        sx = 111320 * math.cos(math.radians(y))
        local = affinity.scale(gap, sx, 111320, origin=(x,y))
        if not 15 <= local.area <= 250:
            continue
        rect = local.minimum_rotated_rectangle
        pts = list(rect.exterior.coords)
        sides = [math.dist(pts[i],pts[i+1]) for i in range(2)]
        # Require actual vertices at three corners and substantial square occupancy.
        vertices = MultiPoint(local.exterior.coords)
        n = sum(vertices.distance(Point(p)) < .55 for p in pts[:4])
        regular = min(sides) >= 6 and max(sides) <= 16 and min(sides)/max(sides) >= .90
        if not (regular and n >= 3 and local.area / rect.area >= .48):
            n = visible_square(local)
        if n >= 3:
            gaps.append(gap)
            corners.append(n)
tree = sh.STRtree(gaps)
protected = set()
factory = osmium.geom.WKBFactory()
def protect(geom):
    protected.update(map(int,tree.query(geom,predicate="intersects")))
for path in extracts:
    print("Checking",path,flush=True)
    processor = osmium.FileProcessor(path).with_locations().with_areas()
    for obj in processor.with_filter(osmium.filter.KeyFilter("natural","water","waterway","landuse")):
        tags = obj.tags
        if not (tags.get("natural") or tags.get("water") or tags.get("waterway") or
                tags.get("landuse") in {"reservoir","basin","forest","meadow","grass"}):
            continue
        if obj.is_area():
            try:
                protect(sh.from_wkb(factory.create_multipolygon(obj)))
            except RuntimeError:
                coords = [(n.lon,n.lat) for ring in obj.outer_rings() for n in ring if n.location.valid()]
                if coords:
                    protect(MultiPoint(coords).envelope)
        elif obj.is_way() and len(obj.nodes)>1 and all(n.location.valid() for n in obj.nodes):
            protect(sh.LineString([(n.lon,n.lat) for n in obj.nodes]))
patches = []
for number,gap in enumerate(gaps):
    if number in protected:
        continue
    x,y = gap.centroid.coords[0]
    sx = 111320 * math.cos(math.radians(y))
    def project(g):
        return affinity.scale(affinity.translate(g,-x,-y),sx,111320,origin=(0,0))
    def inverse(g):
        return affinity.translate(affinity.scale(g,1/sx,1/111320,origin=(0,0)),x,y)
    candidates = index.query(gap.buffer(.0004))
    # Subtract occupied islands, including any within the dissolved coverage hole.
    empty = gap.difference(sh.union_all([regions[i].intersection(gap) for i in candidates]))
    if empty.is_empty or empty.area < 1e-12:
        continue
    target = project(empty)
    # Only boundaries adjoining the gap can be nearest. Sample their full
    # segments at 25 cm spacing (maximum distance error 12.5 cm).
    seeds = {}
    for i in sorted(candidates,key=lambda i:codes[i]):
        edge = project(regions[i].boundary).intersection(target.buffer(.02))
        for point in sh.get_coordinates(sh.segmentize(edge,.25)):
            seeds.setdefault(tuple(point),codes[i])
    if not seeds:
        raise ValueError(f"No surrounding boundaries at {x}, {y}")
    groups = {}
    if len(set(seeds.values())) == 1:
        groups[next(iter(seeds.values()))] = [target]
    else:
        cells = sh.voronoi_polygons(MultiPoint(list(seeds)),extend_to=target.envelope,ordered=True)
        for owner,cell in zip(seeds.values(),cells.geoms,strict=True):
            piece = cell.intersection(target)
            if piece.area:
                groups.setdefault(owner,[]).append(piece)
    for owner,pieces in groups.items():
        geom = inverse(sh.union_all(pieces))
        for part in sh.get_parts(geom):
            if part.geom_type == "Polygon":
                patches.append(dict(type="Feature",properties=dict(code=owner,gap=number,corners=corners[number]),geometry=mapping(part)))
    partition = [piece for pieces in groups.values() for piece in pieces]
    if target.symmetric_difference(sh.union_all(partition)).area > .001 or abs(sum(p.area for p in partition)-target.area) > .001:
        raise ValueError(f"Incomplete or overlapping partition at {x}, {y}")
out = Path("data-sources/postcode-gap-repairs.geojson")
out.write_text(json.dumps(dict(type="FeatureCollection",baseHash=hashlib.sha256(Path(data).read_bytes()).hexdigest(),features=patches),separators=(",",":")))
Path("data-sources/postcode-gap-exclusions.geojson").write_text(json.dumps(dict(type="FeatureCollection",features=[
    dict(type="Feature",properties=dict(gap=i),geometry=mapping(gaps[i])) for i in sorted(protected)]),separators=(",",":")))
print("Candidates",len(gaps),"protected",len(protected),"repaired",len({p["properties"]["gap"] for p in patches}))
