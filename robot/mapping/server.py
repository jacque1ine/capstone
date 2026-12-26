import argparse
import asyncio
import json
import uuid
from aiohttp import web
from .mock import simulate
from .protocol import Source, frame


class Hub:
    def __init__(self, source: Source):
        self.source = source
        self.latest = {"session": frame("session", id=uuid.uuid4().hex, active=True)}
        self.clients = {}

    async def run(self):
        async for event in self.source:
            key = event["type"]
            self.latest[key] = event
            for pending, wake in self.clients.values():
                pending[key] = event
                wake.set()

    async def connect(self, request):
        ws = web.WebSocketResponse(heartbeat=5)
        await ws.prepare(request)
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
                pass
        finally:
            self.clients.pop(ws, None)
            writer.cancel()
            await asyncio.gather(writer, return_exceptions=True)
        return ws

    async def lifecycle(self, app):
        reader = asyncio.create_task(self.run())
        yield
        reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)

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
    args = parser.parse_args()
    source = simulate(args.telemetry)
    if args.source == "flir":
        from .flir import flir

        source = flir(args.flir_url)
    if args.source == "ros2":
        from .ros import ros2

        source = ros2()
    web.run_app(Hub(source).app(), host=args.host, port=args.port)


if __name__ == "__main__":
    main()
