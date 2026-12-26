import asyncio
import math
import time
import aiohttp
from .protocol import grid, pose, health


class Room:
    def __init__(self):
        self.cells = bytearray([255]) * 160 * 120

    def scan(self, x, y, version):
        for row in range(120):
            for col in range(160):
                if math.hypot(col - 80 - x * 20, row - 60 - y * 20) < 46:
                    wall = (
                        col in (0, 159)
                        or row in (0, 119)
                        or (104 < col < 120 and 28 < row < 49)
                        or (col == 49 and row > 65)
                    )
                    self.cells[row * 160 + col] = 100 if wall else 0
        return grid(self.cells, 160, 120, 0.05, dict(x=-4, y=-3), version)


async def simulate(telemetry=None):
    room = Room()
    trail = []
    tick = 0
    async with aiohttp.ClientSession(
        timeout=aiohttp.ClientTimeout(total=0.3)
    ) as client:
        while True:
            start = time.monotonic()
            if telemetry:
                try:
                    async with client.get(telemetry) as response:
                        data = await response.json()
                    if not data["fresh"]:
                        raise ValueError()
                    x, y, a = data["pose"]
                except (
                    aiohttp.ClientError,
                    asyncio.TimeoutError,
                    ValueError,
                    KeyError,
                ):
                    yield health(False)
                    await asyncio.sleep(1)
                    continue
            else:
                t = tick * 0.009
                x, y, a = (
                    2 * math.sin(t),
                    1.6 * math.cos(t),
                    math.atan2(-1.6 * math.sin(t), 2 * math.cos(t)),
                )
            if not trail or math.dist(trail[-1], (x, y)) > 0.04:
                trail.append([x, y])
                trail = trail[-500:]
            yield pose(x, y, a, trail_m=trail)
            if tick % 10 == 0:
                yield room.scan(x, y, tick // 10)
                yield health(True, True, False)
            tick += 1
            await asyncio.sleep(max(0, 0.1 - time.monotonic() + start))
