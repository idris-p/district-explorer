"""Detect consecutive right angles on the exterior of a postcode component."""
from math import cos, radians, sin
import numpy as np
from shapely.geometry import LinearRing


def simplified_outline(polygon):
    """Collapse intermediate vertices within ten centimetres of the edge."""
    left, bottom, _, top = polygon.bounds
    points = np.asarray(polygon.exterior.coords)[:, :2]
    metres = (points - [left, bottom]) * [111320 * cos(radians((bottom + top) / 2)), 111320]
    return LinearRing(metres).simplify(0.1)


def artificial(polygon):
    """Check the outline in local metres, independent of winding and rotation."""
    if polygon.is_empty:
        return False
    ring = simplified_outline(polygon)
    steps = np.diff(np.asarray(ring.coords), axis=0)
    lengths = np.linalg.norm(steps, axis=1)
    unit = steps[lengths > 0] / lengths[lengths > 0, None]
    following = np.roll(unit, -1, axis=0)
    dots = np.sum(unit * following, axis=1)
    cross = unit[:, 0] * following[:, 1] - unit[:, 1] * following[:, 0]
    corners = (np.abs(dots) <= sin(radians(.1))) & ((cross > 0) == ring.is_ccw)
    return bool(np.any(corners & np.roll(corners, 1)))
