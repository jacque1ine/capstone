#!/usr/bin/env python3
"""Fake UGV with a circular footprint. No hardware paths or serial access."""

from aiohttp import web
from ugv01.bridge import bridge
from room import intersects


class SimBridge(bridge.Bridge):
    def update_pose(self, fb):
        old = self.x, self.y
        super().update_pose(fb)
        if intersects(self.x, self.y):
            self.x, self.y = old
            self.v = 0.0


if __name__ == "__main__":
    app = web.Application()
    app["bridge"] = SimBridge(bridge.FakeRobot())
    app.router.add_get("/ws", bridge.websocket)
    app.router.add_get("/telemetry", bridge.telemetry)
    app.on_startup.append(bridge.start_loop)
    app.on_cleanup.append(bridge.stop_loop)
    web.run_app(app, host="0.0.0.0", port=9090, access_log=None)
