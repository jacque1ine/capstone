"""One JSON object per frame. Unix seconds, metres, radians, +x forward, CCW."""

import base64
import time
from typing import AsyncIterator, Literal, Protocol

Kind = Literal["map", "pose", "people", "status", "session"]


class Source(Protocol):
    def __aiter__(self) -> AsyncIterator[dict]: ...


def frame(kind: Kind, timestamp=None, **fields):
    return dict(
        type=kind, timestamp=time.time() if timestamp is None else timestamp, **fields
    )


def grid(cells, width, height, resolution, origin, version, timestamp=None, yaw=0.0):
    """Signed int8 rows from bottom left. -1 unknown, 0..100 probability."""
    if width <= 0 or height <= 0 or len(cells) != width * height or resolution <= 0:
        raise ValueError("invalid grid dimensions")
    return frame(
        "map",
        timestamp,
        width=width,
        height=height,
        resolution_m=resolution,
        origin_m=origin,
        origin_rad=yaw,
        version=version,
        cells_base64=base64.b64encode(cells).decode(),
    )


def pose(x, y, heading, timestamp=None, **extra):
    return frame(
        "pose", timestamp, pose=dict(x_m=x, y_m=y, heading_rad=heading), **extra
    )


def health(connected, localized=False, stale=True, **sensors):
    return frame(
        "status", connected=connected, localized=localized, stale=stale, **sensors
    )
