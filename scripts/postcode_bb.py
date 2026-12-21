"""Reconstruct Clitheroe's district from its neighbours, ignoring the supplied BB7."""

from shapely import Point, Polygon, box, get_parts, make_valid, union_all


def reconstruct(districts: dict) -> Polygon:
    """Return only the enclosed gap containing Clitheroe town centre."""
    centre = Point(-2.393, 53.872)
    window = box(-2.8, 53.68, -2.0, 54.14)
    neighbours = [
        geom if geom.is_valid else make_valid(geom)
        for code, geom in sorted(districts.items())
        if code != "BB7" and window.intersects(geom)
    ]
    gaps = window.difference(union_all(neighbours))
    for gap in get_parts(gaps):
        if isinstance(gap, Polygon) and gap.contains(centre):
            if not gap.is_valid or gap.intersects(window.boundary):
                raise ValueError("Invalid or unbounded BB7 gap around Clitheroe")
            return gap
    raise ValueError("No vacant BB7 gap around Clitheroe")
