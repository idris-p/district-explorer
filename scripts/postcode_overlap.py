"""Resolve complete postcode overlaps without trimming partial intersections."""

from collections import defaultdict

import shapely as sh


def _remove_covered_parts(districts, record):
    parts, owners, secondary = [], [], []
    for code, district in sorted(districts.items()):
        polygons = sorted(sh.get_parts(district), key=lambda p: -p.area)
        secondary.extend(range(len(parts) + 1, len(parts) + len(polygons)))
        parts.extend(polygons)
        owners.extend([code] * len(polygons))

    index = sh.STRtree(parts)
    removed = set()
    # Deciding sequentially ensures matching secondary polygons cannot both
    # disappear. Primary polygons always survive this step.
    for i in secondary:
        part = parts[i]
        candidates = [j for j in index.query(part, predicate="intersects")
                      if owners[j] != owners[i] and j not in removed]
        if not candidates:
            continue
        covering = next((j for j in candidates if parts[j].covers(part)), None)
        if covering is not None:
            codes = [owners[covering]]
        else:
            if len(candidates) == 1:
                continue
            # Discard boundary-only contacts before computing an expensive union.
            contributors = [j for j in candidates if not parts[j].touches(part)]
            if len(contributors) < 2 or not sh.union_all([parts[j] for j in contributors]).covers(part):
                continue
            codes = sorted({owners[j] for j in contributors})
        removed.add(i)
        record(owners[i], "remove_covered_secondary",
               f"Polygon at {part.bounds} covered by {', '.join(codes)}")

    changed = {owners[i] for i in removed}
    retained = defaultdict(list)
    for i, code in enumerate(owners):
        if code in changed and i not in removed:
            retained[code].append(parts[i])
    for code, polygons in retained.items():
        districts[code] = polygons[0] if len(polygons) == 1 else sh.MultiPolygon(polygons)


def _enclosed_parts(host, parts):
    """Recognise the primary footprint even when the host already has holes.

    Allow the map simplification tolerance of ten metres. The buffer is
    only a test: never subtract buffered geometry or fill existing holes.
    """
    primary = parts[0]
    if host.area <= primary.area:
        return []
    tolerance = 10 / 111320  # conservative degrees in Great Britain
    west, south, east, north = host.bounds
    x0, y0, x1, y1 = primary.bounds
    if (x0 < west - tolerance or y0 < south - tolerance or
            x1 > east + tolerance or y1 > north + tolerance):
        return []
    if host.intersection(primary).area < .99 * primary.area:
        return []
    shell = sh.Polygon(host.exterior).buffer(tolerance)
    if not shell.covers(primary):
        return []
    return [p for p in parts if shell.covers(p) and host.intersects(p)]


def clean_overlaps(districts, record):
    """Edit valid polygonal districts in place and record each change."""
    _remove_covered_parts(districts, record)
    codes = sorted(districts)
    shapes = [districts[code] for code in codes]
    parts = [sorted(sh.get_parts(g), key=lambda p: -p.area) for g in shapes]
    index = sh.STRtree(shapes)
    # Use the same snapshot for all tests so nested chains are independent
    # of iteration order. Equal districts have no unambiguous smaller owner.
    for i, outer in enumerate(shapes):
        children = sorted(j for j in index.query(outer, predicate="covers")
                          if j != i and not outer.equals(shapes[j]))
        cuts = [shapes[j] for j in children]
        enclosed = []
        for j in sorted(index.query(outer)):
            if j == i or j in children or shapes[j].area >= outer.area:
                continue
            for host in parts[i]:
                pieces = _enclosed_parts(host, parts[j])
                if pieces:
                    cuts.extend(pieces)
                    enclosed.append(codes[j])
                    break
        if not cuts:
            continue
        result = outer.difference(sh.union_all(cuts))
        if result.is_empty or not result.is_valid or result.geom_type not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"Cannot safely subtract contained districts from {codes[i]}")
        districts[codes[i]] = result
        if children:
            record(codes[i], "subtract_contained", ", ".join(codes[j] for j in children))
        if enclosed:
            record(codes[i], "subtract_enclosed_footprint", ", ".join(enclosed))
