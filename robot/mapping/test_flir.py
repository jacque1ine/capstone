import unittest
from aiohttp import web
from aiohttp.test_utils import TestServer
from .flir import flir


class Adapter(unittest.IsolatedAsyncioTestCase):
    async def test_pi(self):
        async def read(request):
            return web.json_response(
                dict(
                    version=3,
                    status="ok",
                    age_s=5,
                    updated=123,
                    width=2,
                    height=1,
                    resolution_m=0.05,
                    origin_m=dict(x=-1, y=0),
                    cells_base64="/2Q=",
                    pose=dict(x_m=1, y_m=0, heading_rad=0),
                    people=[dict(id=7)],
                )
            )

        app = web.Application()
        app.router.add_get("/api/map/grid", read)
        async with TestServer(app) as server:
            stream = flir(str(server.make_url("/")))
            events = [await anext(stream) for _ in range(4)]
            await stream.aclose()
            self.assertEqual(events[0]["cells_base64"], "/2Q=")
            self.assertEqual(events[2]["people"][0]["id"], 7)
            self.assertTrue(events[3]["stale"])
            self.assertFalse(events[3]["localized"])
