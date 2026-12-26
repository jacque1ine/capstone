import asyncio
import base64
import time
import aiohttp
from .protocol import frame, grid, health


async def flir(url):
    previous = None
    changed = time.monotonic()
    async with aiohttp.ClientSession(
        timeout=aiohttp.ClientTimeout(total=1.5)
    ) as client:
        while True:
            try:
                async with client.get(url.rstrip("/") + "/api/map/grid") as response:
                    response.raise_for_status()
                    body = await response.json()
                if not isinstance(body, dict):
                    raise ValueError()
                stamp = body.get("updated", time.time() - body.get("age_s", 0))
                version = body.get("version", stamp)
                if version != previous:
                    event = grid(
                        base64.b64decode(body["cells_base64"], validate=True),
                        body["width"],
                        body["height"],
                        body["resolution_m"],
                        body["origin_m"],
                        version,
                        stamp,
                    )
                    previous = version
                    changed = time.monotonic()
                    yield event
                    if body.get("pose"):
                        yield frame(
                            "pose",
                            stamp,
                            pose=body["pose"],
                            trail_m=body.get("trail_m", []),
                        )
                    yield frame("people", stamp, people=body.get("people", []))
                stale = body.get("age_s", 0) > 3 or time.monotonic() - changed > 3
                yield health(
                    True,
                    not stale and body.get("status") == "ok" and bool(body.get("pose")),
                    stale,
                )
            except (
                aiohttp.ClientError,
                asyncio.TimeoutError,
                TypeError,
                ValueError,
                KeyError,
            ):
                yield health(False)
            await asyncio.sleep(1)
