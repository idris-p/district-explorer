"""Extract London place nodes and mapped place polygons from a Geofabrik PBF."""
import json
import sys
import osmium
from shapely import STRtree, from_wkb
from shapely.geometry import shape, mapping, Point

def features(name):
    with open(f"public/data/{name}.geojson", encoding="utf8") as f:
        return json.load(f)["features"]

districts = [f for f in features("boroughs") if f["properties"]["id"].startswith("E09")]
if len(districts) != 33:
    raise ValueError("Expected the 32 London boroughs and City of London")
tree = STRtree([shape(d["geometry"]) for d in districts])
places = ("town", "suburb", "neighbourhood", "village")
factory = osmium.geom.WKBFactory()
points, areas, open_spaces = [], [], []
space_tags = [("boundary", "protected_area"), ("leisure", "park"), ("natural", "wood")]
reader = osmium.FileProcessor(sys.argv[1]).with_areas().with_filter(osmium.filter.TagFilter(
    *[("place", p) for p in places], *space_tags))
for item in reader:
    name = item.tags.get("name")
    if not name or not (item.is_node() or item.is_area()):
        continue
    if item.is_node():
        point = Point(item.location.lon, item.location.lat)
    else:
        try:
            geometry = from_wkb(factory.create_multipolygon(item))
        except RuntimeError:
            print('Skipping invalid area', item.id)
            continue
        if not geometry.is_valid:
            continue
        point = geometry.representative_point()
    for i in tree.query(point, predicate="intersects"):
        borough = districts[i]["properties"]["name"]
        if item.tags.get("place") not in places:
            if item.is_area():
                open_spaces.append([name, point.x, point.y, borough])
            break
        row = [name, round(point.x, 6), round(point.y, 6), item.tags["place"], borough, "OSM", None, dict(item.tags)]
        if item.is_node():
            points.append(row)
        else:
            areas.append([row, mapping(geometry)])
        break

print(len(points), len(areas))
with open(".data-temp/osm-places.json", "w", encoding="utf8") as f:
    json.dump(dict(points=points, areas=areas, openSpaces=open_spaces), f, ensure_ascii=False)


