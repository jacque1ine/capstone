"""SCOUT read-only WebSocket fixture server. Start with python3 server.py."""
import argparse
import asyncio
import copy
import json
import math
import os
import time
from pathlib import Path

from aiohttp import WSMsgType, web

ROOT = Path(__file__).resolve().parent
EXAMPLES = ROOT / "fixtures"


def load_sample(name):
    return json.loads((EXAMPLES / name).read_text())


START_MAP = load_sample("map.sample.json")
END_MAP = load_sample("map.revealed.json")
START_POSE = load_sample("pose.sample.json")
POSE_TOPIC = os.environ.get("POSE_TOPIC") or START_POSE["topic"]
if POSE_TOPIC == START_MAP["topic"]:
    raise ValueError("Map and pose need distinct topics")
TOPICS = {START_MAP["topic"], POSE_TOPIC}


def pose_at(elapsed):
    # Travel north for 8 s, turn right in place for 4 s, then travel east for 12 s.
    y = 0.25 + min(elapsed, 8) / 8
    turn = min(max(elapsed - 8, 0), 4) / 4
    yaw = (1 - turn) * math.pi / 2
    x = 0.75 + 2 * min(max(elapsed - 12, 0), 12) / 12
    frame = copy.deepcopy(START_POSE)
    p = frame["msg"]["pose"]["pose"]
    p["position"].update(x=x, y=y)
    p["orientation"].update(z=math.sin(yaw / 2), w=math.cos(yaw / 2))
    return frame


class Run:
    def __init__(self):
        self.start = None

    def frame(self, topic):
        if self.start is None:
            self.start = time.monotonic()
        elapsed = time.monotonic() - self.start
        if topic == POSE_TOPIC:
            frame = pose_at(elapsed)
        else:
            frame = copy.deepcopy(START_MAP if elapsed < 16 else END_MAP)
        frame["topic"] = topic
        ms = int(elapsed * 1000)
        frame["msg"]["header"]["stamp"] = {"sec": 1 + ms // 1000, "nanosec": ms % 1000 * 1_000_000}
        return frame


async def websocket(request):
    socket = web.WebSocketResponse()
    await socket.prepare(request)
    subscribed = set()
    run = Run()  # Each client can start the same deterministic run on demand.

    async def stream():
        tick = 0
        while True:
            await asyncio.sleep(0.2)
            tick += 1
            for topic in sorted(subscribed):
                if topic == POSE_TOPIC or tick % 5 == 0:
                    await socket.send_json(run.frame(topic))

    sender = asyncio.create_task(stream())
    try:
        async for incoming in socket:
            if incoming.type != WSMsgType.TEXT:
                continue
            try:
                message = json.loads(incoming.data)
            except ValueError:
                continue
            if not isinstance(message, dict):
                continue
            topic = message.get("topic")
            if not isinstance(topic, str) or topic not in TOPICS:
                continue
            if message.get("op") == "subscribe" and topic not in subscribed:
                subscribed.add(topic)
                await socket.send_json(run.frame(topic))
            elif message.get("op") == "unsubscribe":
                subscribed.discard(topic)
    finally:
        sender.cancel()
        await asyncio.gather(sender, return_exceptions=True)
    return socket


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=os.getenv("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=os.getenv("PORT", "9090"))
    parser.add_argument("--detailed", action="store_true", help="Replay the 0.05 m/cell room")
    args = parser.parse_args()
    if args.detailed:
        START_MAP = load_sample("detailed/map.sample.json")
        END_MAP = load_sample("detailed/map.revealed.json")
    app = web.Application()
    app.router.add_get("/ws", websocket)
    web.run_app(app, host=args.host, port=args.port)
