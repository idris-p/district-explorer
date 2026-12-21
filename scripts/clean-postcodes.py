"""Clean published district topology and audit against the pre-cleanup coverage."""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

import shapely as sh
from postcode_bb import reconstruct
from postcode_overlap import clean_overlaps
from postcode_rect import artificial, simplified_outline


def load(path):
    data = json.loads(Path(path).read_bytes())
    districts = {f["properties"]["code"]: sh.geometry.shape(f["geometry"]) for f in data["features"]}
    if len(districts) != len(data["features"]):
        raise ValueError("Duplicate districts")
    return data, districts


def close_new_holes(before, after, edits, record):
    """Close only wholly new holes, never extend across an existing waterway or coast."""
    codes = sorted(after)
    tree = sh.STRtree([after[c] for c in codes])
    for code in sorted(edits):
        if not any(e["operation"] in ("replace", "remove_rectangular_component") for e in edits[code]):
            continue
        lost = before[code].difference(after[code])
        if lost.is_empty:
            continue
        window = sh.box(*lost.bounds).buffer(.01)
        neighbours = sorted(codes[i] for i in tree.query(window, predicate="intersects"))
        union = sh.union_all([after[c] for c in neighbours])
        for gap in sh.get_parts(window.difference(union)):
            if gap.area <= 1e-15 or gap.intersects(window.boundary) or not lost.intersects(gap):
                continue
            if gap.difference(lost).area > 1e-15:
                continue
            candidates = ((after[c].boundary.intersection(gap.boundary).length, c)
                          for c in neighbours if c != code)
            length, owner = max(candidates, default=(0, None))
            if length > 0:
                after[owner] = after[owner].union(gap)
                record(owner, "close_new_hole", f"Longest shared boundary at {gap.bounds} after removing {code} geometry")


def audit(before, after, changed):
    codes = sorted(after)
    shapes = [after[c] for c in codes]
    tree = sh.STRtree(shapes)
    overlaps, losses = [], []
    # Ignore only roundoff at coincident borders (less than 0.00001 m²).
    for i, shape in enumerate(shapes):
        code = codes[i]
        if shape.is_empty or not shape.is_valid or shape.geom_type not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"{code}: {sh.is_valid_reason(shape)}")
        for j in sorted(tree.query(shape)):
            if j <= i or not sh.relate_pattern(shape, shapes[j], "2********"):
                continue
            area = shape.intersection(shapes[j]).area
            if area <= 1e-15:
                continue
            other = codes[j]
            prior = before[code].intersection(before[other]).area
            if area > prior + 1e-15:
                raise ValueError(f"New overlap between {code} and {other}")
            overlaps.append([code, other, area])
        if code in changed:
            lost = before[code].difference(shape)
            for j in tree.query(lost, predicate="intersects"):
                if lost.is_empty:
                    break
                lost = lost.difference(shapes[j])
            if lost.area > 1e-15:
                losses.append([code, lost.area, lost.bounds])
    return overlaps, losses


def main(source, output, report):
    data, districts = load(source)
    edits = defaultdict(list)
    review = []

    def record(code, operation, detail):
        edits[code].append(dict(operation=operation, detail=detail))

    for code, g in districts.items():
        if not g.is_valid:
            record(code, "make_valid", sh.is_valid_reason(g))
            districts[code] = sh.make_valid(g, method="structure", keep_collapsed=False)
    # CR0 surrounds the principal CR9 polygon and meets its detached piece.
    # Dissolve before containment checks so neither becomes a hole in CR0.
    districts["CR0"] = districts["CR0"].union(districts.pop("CR9"))
    record("CR0", "absorb_neighbour", "Retired CR9 and merged both components into CR0.")
    data["features"] = [f for f in data["features"] if f["properties"]["code"] != "CR9"]
    before = districts.copy()
    districts["BB7"] = reconstruct(districts)
    record("BB7", "replace", "Discarded supplied polygon and filled the enclosed gap at Clitheroe.")
    print("BB7 reconstructed", flush=True)
    for code, g in districts.items():
        parts = sorted(sh.get_parts(g), key=lambda p: -p.area)
        retained = []
        for i, p in enumerate(parts):
            if artificial(p):
                # Incidental right angles occur even on large, irregular mainland
                # boundaries. Flag those instead of deleting inhabited districts.
                if not i or len(simplified_outline(p).coords) > 10:
                    review.append([code, i, p.bounds, len(p.exterior.coords)])
                else:
                    record(code, "remove_rectangular_component", str(p.bounds))
                    continue
            retained.append(p)
        if len(retained) < len(parts):
            districts[code] = retained[0] if len(retained) == 1 else sh.MultiPolygon(retained)
    print("Review", len(review), flush=True)
    clean_overlaps(districts, record)
    close_new_holes(before, districts, edits, record)
    print("Auditing", len(edits), flush=True)
    overlaps, losses = audit(before, districts, edits)
    for f in data["features"]:
        code = f["properties"]["code"]
        if code in edits:
            f["geometry"] = sh.geometry.mapping(districts[code])
    summary = dict(districts=len(districts), modified=len(edits), invalid=0,
                   operations=Counter(e["operation"] for items in edits.values() for e in items),
                   remainingOverlapPairs=len(overlaps), coverageLosses=len(losses), rectangleReview=len(review))
    result = dict(summary=summary, notes={
        "rectangleReview": "Retained complex outlines or primary components to avoid deleting genuine territory. Rows: code, zero-based index by descending area before overlap cleanup, bounds, exterior vertex count.",
        "remainingOverlaps": "Existing partial or equal overlaps without a unique owner. Rows: codes and area in square degrees. No pair increased by more than 1e-15 square degrees compared with the validity-repaired baseline.",
        "coverageLosses": "Uncovered portions of discarded geometry, including exposed coast or existing gaps. Rows: code, area in square degrees, bounds. No extrapolation over open space.",
        "bounds": "Minimum longitude, minimum latitude, maximum longitude, maximum latitude (WGS84)."
    }, modifications=dict(sorted(edits.items())),
                  rectangleReview=review, remainingOverlaps=overlaps, coverageLosses=losses)
    Path(report).write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")
    Path(output).write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf8")
    print(summary)


if __name__ == "__main__":
    main(*sys.argv[1:])
