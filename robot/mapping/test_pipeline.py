import asyncio
import base64
import unittest
from unittest.mock import patch
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from ugv01.bridge import bridge
from .server import Hub, simulate
from .mock import Room


class Tracking(unittest.TestCase):
    def test_room(self):
        room = Room()
        data = base64.b64decode(room.scan(0, 0, 1)["cells_base64"])
        self.assertEqual(set(data), {0, 100, 255})
        self.assertEqual(data[60 * 160 + 80], 0)
        self.assertEqual(data[40 * 160 + 108], 100)
        self.assertLess(
            base64.b64decode(room.scan(2, 0, 2)["cells_base64"]).count(255),
            data.count(255),
        )

    def test_feedback(self):
        robot = bridge.Bridge(bridge.FakeRobot())
        self.assertFalse(robot.telemetry()["fresh"])
        robot.robot_ok = True
        with patch.object(bridge.time, "time", side_effect=[10, 10.1, 10.2, 11, 12]):
            robot.update_pose(dict(L=0.2, R=0.2))
            robot.update_pose(dict(L=0.2, R=0.2, y=90))
            self.assertAlmostEqual(robot.x, 0.02)
            robot.update_pose(dict(L=-0.075, R=0.075))
            self.assertAlmostEqual(robot.theta, 0.1)
            self.assertFalse(robot.telemetry()["fresh"])
            robot.update_pose(dict(L=1, R=1))
            self.assertAlmostEqual(robot.x, 0.02)
        self.assertIsNone(bridge.parse_imu({}, 1))
        self.assertEqual(
            bridge.parse_imu(dict(gx=1, gy=2, gz=3, ax=4, ay=5, az=6), 1),
            dict(timestamp=1, gyro=[1, 2, 3], accel=[4, 5, 6]),
        )


class Stream(unittest.IsolatedAsyncioTestCase):
    async def test_multiple_clients(self):
        hub = Hub(simulate())
        async with TestClient(TestServer(hub.app())) as client:
            a, b = [await client.ws_connect("/ws") for _ in range(2)]

            async def snapshot(ws):
                events = {}
                while len(events) < 4:
                    e = await ws.receive_json(timeout=2)
                    events[e["type"]] = e
                return events

            first = await snapshot(a)
            self.assertEqual(first["map"], (await snapshot(b))["map"])
            await a.close()
            moved = await b.receive_json(timeout=2)
            self.assertNotEqual(first["pose"]["pose"], moved["pose"])
            c = await client.ws_connect("/ws")
            self.assertEqual(first["session"], (await snapshot(c))["session"])

    async def test_telemetry_cannot_keep_driving(self):
        app = web.Application()
        robot = bridge.Bridge(bridge.FakeRobot())
        app["bridge"] = robot
        app.router.add_get("/ws", bridge.websocket)
        app.router.add_get("/telemetry", bridge.telemetry)
        app.on_startup.append(bridge.start_loop)
        app.on_cleanup.append(bridge.stop_loop)
        async with TestClient(TestServer(app)) as client:
            stream = simulate(str(client.make_url("/telemetry")))
            controller = await client.ws_connect("/ws")
            await controller.send_json(
                dict(op="publish", topic="/cmd_vel", msg=dict(linear=dict(x=0.2)))
            )
            await asyncio.sleep(0.15)
            event = await asyncio.wait_for(anext(stream), 2)
            self.assertEqual(event["pose"]["x_m"], robot.x)
            self.assertGreater(robot.x, 0)
            await controller.close()
            await asyncio.sleep(0.05)
            self.assertEqual(robot.robot.left, 0)
            await stream.aclose()
