"""Synthetic geometry regressions for the postcode cleanup pipeline."""
import json
import unittest
from pathlib import Path

from shapely import MultiPolygon, Polygon, box, union_all
from shapely.geometry import shape
from postcode_bb import reconstruct
from postcode_overlap import clean_overlaps
from postcode_rect import artificial


class CleanupTests(unittest.TestCase):
    def test_published_enclaves(self):
        pairs = [("SP10", "SP11"), ("CV22", "CV23"), ("CF47", "CF48")]
        codes = {code for pair in pairs for code in pair}
        path = Path(__file__).resolve().parents[1] / "public/data/postcodes.geojson"
        features = json.loads(path.read_bytes())["features"]
        districts = {f["properties"]["code"]: shape(f["geometry"]) for f in features
                     if f["properties"]["code"] in codes}
        for child, host in pairs:
            with self.subTest(child=child):
                inner, outer = districts[child], districts[host]
                self.assertTrue(inner.is_valid and outer.is_valid)
                self.assertLess(inner.intersection(outer).area, 1e-15)
                self.assertGreater(inner.boundary.intersection(outer.boundary).length, 0)

    def test_host_with_existing_holes_and_detached_inner_island(self):
        inner = box(2, 2, 6, 6)
        external = box(9, 3, 11, 4)
        host = box(0, 0, 10, 10) - box(3, 3, 3.1, 3.1) - box(7, 7, 8, 8)
        child = MultiPolygon([inner, external])
        districts = {"A": host, "B": child}
        clean_overlaps(districts, lambda *_: None)
        self.assertTrue(districts["A"].equals(host - inner))
        self.assertTrue(districts["B"].equals(child))
        self.assertTrue(union_all(list(districts.values())).equals(host | child))

    def test_tolerance_is_not_applied_to_subtracted_boundary(self):
        host = box(0, 51, .1, 51.1)
        inner = box(-.00004, 51.03, .02, 51.06)
        districts = {"A": host, "B": inner}
        clean_overlaps(districts, lambda *_: None)
        self.assertTrue(districts["A"].equals(host - inner))
        self.assertTrue(districts["B"].equals(inner))

    def test_neighbour_with_narrow_protrusion_is_not_an_enclave(self):
        host = box(0, 51, .1, 51.1)
        neighbour = box(.01, 51.01, .09, 51.09) | box(.08, 51.04, .12, 51.0401)
        districts = {"A": host, "B": neighbour}
        clean_overlaps(districts, lambda *_: None)
        self.assertTrue(districts["A"].equals(host))

    def test_containment_chain(self):
        districts = {"A": box(0, 0, 8, 8), "B": box(1, 1, 7, 7), "C": box(2, 2, 3, 3)}
        original = districts.copy()
        clean_overlaps(districts, lambda *_: None)
        self.assertTrue(districts["C"].equals(original["C"]))
        self.assertTrue(districts["A"].equals(original["A"] - original["B"]))
        self.assertTrue(districts["B"].equals(original["B"] - original["C"]))

    def test_multiple_owners_and_partial_enclave(self):
        primary = box(10, 10, 15, 15)
        partial = box(3, 1, 5, 2)
        districts = {"A": MultiPolygon([box(1, 1, 2.5, 2), primary, partial]),
                     "B": box(0, 0, 2, 3), "C": box(2, 0, 4, 3)}
        coverage = union_all(list(districts.values()))
        clean_overlaps(districts, lambda *_: None)
        self.assertTrue(districts["A"].equals(MultiPolygon([primary, partial])))
        self.assertTrue(coverage.equals(union_all(list(districts.values()))))

    def test_straight_edge_and_reversed_winding(self):
        points = [(0, 51), (.001, 51.0000001), (.002, 51), (.002, 51.002),
                  (.001, 51.003), (0, 51.002)]
        self.assertTrue(artificial(Polygon(points)))
        self.assertTrue(artificial(Polygon(points[::-1])))
        self.assertFalse(artificial(Polygon([(0, 51), (.001, 51), (0, 51.002)])))

    def test_clitheroe_gap(self):
        gap = box(-2.41, 53.85, -2.36, 53.91)
        frame = box(-2.5, 53.8, -2.3, 54) - gap
        self.assertTrue(reconstruct({"BB7": frame, "BB1": frame}).equals(gap))
        with self.assertRaises(ValueError):
            reconstruct({"BB7": frame})


if __name__ == "__main__":
    unittest.main()
