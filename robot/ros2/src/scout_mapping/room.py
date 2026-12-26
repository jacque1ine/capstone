"""Planar, instantaneous laser returns in a fixed world. All lengths in metres."""

import math

# Outer walls and a partial divider with a central doorway, plus two cabinets.
VERTICAL = [(-4, -3, 3), (5, -3, 3), (1.5, -3, -1), (1.5, 1, 3)]
HORIZONTAL = [(-3, -4, 5), (3, -4, 5)]
for x, y, w, h in [(-2.5, 1, 1, 0.6), (3, -2, 0.7, 1)]:
    VERTICAL.extend([(x, y, y + h), (x + w, y, y + h)])
    HORIZONTAL.extend([(y, x, x + w), (y + h, x, x + w)])


def intersects(x, y, radius=0.18):
    for a, b, walls in [(x, y, VERTICAL), (y, x, HORIZONTAL)]:
        for wall, lo, hi in walls:
            if math.hypot(a - wall, b - min(hi, max(lo, b))) < radius:
                return True
    return False


def ranges(x, y, heading, count=360, maximum=10.0):
    result = []
    for i in range(count):
        angle = heading - math.pi + math.tau * i / count
        dx, dy = math.cos(angle), math.sin(angle)
        nearest = math.inf
        for a, b, da, db, walls in [
            (x, y, dx, dy, VERTICAL),
            (y, x, dy, dx, HORIZONTAL),
        ]:
            if abs(da) < 1e-12:
                continue
            for wall, lo, hi in walls:
                distance = (wall - a) / da
                if 0 < distance < nearest and lo <= b + distance * db <= hi:
                    nearest = distance
        result.append(nearest if nearest <= maximum else math.inf)
    return result
