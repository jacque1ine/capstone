import math
import argparse
import asyncio
import uuid
from aiohttp import web
from .mock import simulate
from .protocol import Source, frame, health
from .sessions import Journal


class Hub:
    def __init__(self, source: Source, journal=None, replaying=False):
        self.source = source
        self.journal = journal
        self.replaying = replaying
        self.clients = {}
        self.latest = {} if replaying or not journal else journal.latest()
        if not self.latest:
            self.publish(frame("session", id=uuid.uuid4().hex, active=True))
        self.latest["status"] = health(False)
        self.current = {}
        self.trail = self.latest.get("pose", {}).get("trail_m", []).copy()
        self.version = self.latest.get("map", {}).get("version", 0)

    def publish(self, event):
        key = event["type"]
        self.latest[key] = event
        if self.journal and not self.replaying:
            self.journal.save(self.latest["session"]["id"], event)
        for pending, wake in self.clients.values():
            pending[key] = event
            wake.set()

    def command(self, data):
        if self.replaying or not isinstance(data, dict):
            return
        session = data.get("id")
        if not isinstance(session, str) or not 0 < len(session) <= 100:
            return
        if data.get("action") == "start" and session != self.latest["session"]["id"]:
            self.latest.clear()
            self.trail = []
            for pending, _ in self.clients.values():
                pending.clear()
            self.publish(frame("session", id=session, active=True))
            for event in self.current.values():
                self.publish(event)
        elif data.get("action") == "end" and session == self.latest["session"]["id"]:
            self.publish(frame("session", id=session, active=False))

    async def run(self):
        try:
            async for event in self.source:
                key = event["type"]
                if self.replaying:
                    self.publish(event)
                    continue
                if key == "map":
                    self.version += 1
                    event = dict(event, version=self.version)
                if key != "pose":
                    self.current[key] = event
                if not self.latest["session"]["active"]:
                    continue
                if key == "pose":
                    p = event["pose"]
                    xy = [p["x_m"], p["y_m"]]
                    if not self.trail or math.dist(self.trail[-1], xy) > 0.04:
                        self.trail.append(xy)
                        del self.trail[:-500]
                    if not event.get("trail_m"):
                        event = dict(event, trail_m=self.trail.copy())
                self.publish(event)
        finally:
            if self.replaying:
                self.publish(health(False))

    async def connect(self, request):
        ws = web.WebSocketResponse(heartbeat=5)
        try:
            await ws.prepare(request)
        except ConnectionResetError:
            # React development mode can close a link during the upgrade.
            return web.Response(status=400)
        pending, wake = self.clients[ws] = (self.latest.copy(), asyncio.Event())
        wake.set()

        async def send():
            try:
                while True:
                    await wake.wait()
                    wake.clear()
                    batch = list(pending.values())
                    pending.clear()
                    for event in batch:
                        await asyncio.wait_for(ws.send_json(event), 5)
            finally:
                await ws.close()

        writer = asyncio.create_task(send())
        try:
            async for message in ws:
                try:
                    self.command(message.json())
                except (TypeError, ValueError):
                    continue
        finally:
            self.clients.pop(ws, None)
            writer.cancel()
            await asyncio.gather(writer, return_exceptions=True)
        return ws

    async def lifecycle(self, app):
        reader = asyncio.create_task(self.run())

        def finished(task):
            if not task.cancelled() and task.exception():
                app.logger.error("Mapping source failed", exc_info=task.exception())
                self.publish(health(False))

        reader.add_done_callback(finished)
        yield
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)
        if self.journal:
            self.journal.db.close()

    async def shutdown(self, app):
        await asyncio.gather(*(ws.close() for ws in list(self.clients)))

    def app(self):
        app = web.Application()
        app.router.add_get("/ws", self.connect)
        app.cleanup_ctx.append(self.lifecycle)
        app.on_shutdown.append(self.shutdown)
        return app


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=9091)
    parser.add_argument("--source", choices=["mock", "flir", "ros2"], default="mock")
    parser.add_argument(
        "--telemetry", help="Follow a fake bridge instead of the automatic tour"
    )
    parser.add_argument("--flir-url", default="http://flirpi.local:8000")
    parser.add_argument("--db")
    parser.add_argument("--replay", help="Recorded session ID")
    args = parser.parse_args()
    journal = Journal(args.db or f".scout/{args.source}.sqlite")
    source = simulate(args.telemetry)
    if args.source == "flir":
        from .flir import flir

        source = flir(args.flir_url)
    if args.source == "ros2":
        from .ros import ros2

        source = ros2()
    if args.replay:
        source = journal.replay(args.replay)
    web.run_app(
        Hub(source, journal, bool(args.replay)).app(), host=args.host, port=args.port
    )


if __name__ == "__main__":
    main()
