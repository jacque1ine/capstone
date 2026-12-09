"""Drive the UGV01 for a few seconds through the bridge, then stop.

    ugv01/.venv/bin/python ugv01/scripts/drive.py                  # 0.2 m/s for 2 s
    ugv01/.venv/bin/python ugv01/scripts/drive.py --speed 0.1 --turn 0.5 --seconds 1.5
    ugv01/.venv/bin/python ugv01/scripts/drive.py --url ws://<laptop-ip>:9090/ws

Sends /cmd_vel at 10 Hz like the app's joystick, then one zero and STOP.
Ctrl-C stops the robot too.
"""

import argparse
import asyncio
import time

import aiohttp


async def main(args):
    async with aiohttp.ClientSession() as session:
        async with session.ws_connect(args.url) as ws:

            async def send(topic, msg):
                await ws.send_json({"op": "publish", "topic": topic, "msg": msg})

            async def stop():
                await send("/cmd_vel", {"linear": {"x": 0.0}, "angular": {"z": 0.0}})
                await send("/scout/stop", {})

            print(f"driving {args.speed} m/s, turn {args.turn} rad/s, for {args.seconds} s")
            try:
                end = time.monotonic() + args.seconds
                while time.monotonic() < end:
                    await send("/cmd_vel", {"linear": {"x": args.speed}, "angular": {"z": args.turn}})
                    await asyncio.sleep(0.1)
            finally:
                await stop()
                print("stopped")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="ws://localhost:9090/ws")
    ap.add_argument("--speed", type=float, default=0.2, help="m/s, negative to reverse")
    ap.add_argument("--turn", type=float, default=0.0, help="rad/s, positive turns left")
    ap.add_argument("--seconds", type=float, default=2.0)
    try:
        asyncio.run(main(ap.parse_args()))
    except KeyboardInterrupt:
        pass  # the finally block already sent STOP
