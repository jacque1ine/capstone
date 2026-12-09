"""Measure how long the UGV01 takes to stop, and how far it rolls.

    ugv01/.venv/bin/python ugv01/scripts/stop_time.py                 # link loss, 3 runs
    ugv01/.venv/bin/python ugv01/scripts/stop_time.py --mode release  # joystick let go
    ugv01/.venv/bin/python ugv01/scripts/stop_time.py --mode stop     # STOP pressed
    ugv01/.venv/bin/python ugv01/scripts/stop_time.py --runs 5 --csv ugv01/logs/stop_time.csv

Each run drives until the tracks report 90% of --speed, then:
    lost     stops sending commands, as if the iPad or Wi-Fi died. Only the
             bridge's watchdog (WATCHDOG_S) can stop the robot.
    release  sends one zero-speed command, as the app does on joystick release.
    stop     sends STOP (/scout/stop).

Stop time runs from that moment to the first /odom message with the tracks at
zero. /odom comes 10 times a second, so times are accurate to about 0.1 s.
The spec is: robot stopped within 1 s of losing the link (specs.md 5).

Runs alternate forwards and backwards so the robot stays in roughly one place.
Needs about 1 m of clear floor. Keep someone ready to stop it by hand.
"""

import argparse
import asyncio
import csv
import math
import time

import aiohttp

SPEC_S = 1.0          # specs.md 5: stopped within 1 s of losing the link
STILL_MS = 0.01       # m/s: tracks below this count as stopped
GIVE_UP_S = 3.0       # not stopped after this long: STOP it and call it a fail
FULL_SPEED = 0.9      # cut off once the tracks report this share of --speed


class Robot:
    def __init__(self, ws):
        self.ws = ws
        self.v = None
        self.x = self.y = 0.0
        self.odom_at = 0.0
        self.new_odom = asyncio.Event()

    async def listen(self):
        async for msg in self.ws:
            if msg.type != aiohttp.WSMsgType.TEXT:
                continue
            data = msg.json()
            if data.get("op") == "publish" and data.get("topic") == "/odom":
                m = data["msg"]
                self.v = m["twist"]["twist"]["linear"]["x"]
                p = m["pose"]["pose"]["position"]
                self.x, self.y = p["x"], p["y"]
                self.odom_at = time.monotonic()
                self.new_odom.set()

    async def send(self, topic, msg):
        await self.ws.send_json({"op": "publish", "topic": topic, "msg": msg})

    async def drive(self, speed):
        await self.send("/cmd_vel", {"linear": {"x": speed}, "angular": {"z": 0.0}})

    async def stop(self):
        await self.drive(0.0)
        await self.send("/scout/stop", {})

    async def next_odom(self, timeout):
        self.new_odom.clear()
        await asyncio.wait_for(self.new_odom.wait(), timeout)


async def one_run(robot, speed, mode, max_drive_s):
    # Drive until the tracks report nearly the asked speed, so every run stops from it.
    start = time.monotonic()
    while True:
        await robot.drive(speed)
        await asyncio.sleep(0.1)
        if robot.v is not None and abs(robot.v) >= FULL_SPEED * abs(speed):
            break
        if time.monotonic() - start > max_drive_s:
            if robot.v is None or abs(robot.v) < abs(speed) / 2:
                await robot.stop()
                raise RuntimeError(f"robot never reached speed (tracks at {robot.v} m/s); is it on the floor?")
            break  # close enough: the result line shows the speed it stopped from

    moving_at = robot.v
    x0, y0 = robot.x, robot.y
    if mode == "release":
        await robot.drive(0.0)
    elif mode == "stop":
        await robot.send("/scout/stop", {})
    t0 = time.monotonic()  # "lost": nothing sent from here on

    while True:
        try:
            await robot.next_odom(GIVE_UP_S - (time.monotonic() - t0))
        except asyncio.TimeoutError:
            await robot.stop()
            return {"stop_s": None, "rolled_m": None, "moving_ms": moving_at}
        if abs(robot.v) < STILL_MS:
            return {
                "stop_s": robot.odom_at - t0,
                "rolled_m": math.hypot(robot.x - x0, robot.y - y0),
                "moving_ms": moving_at,
            }


async def main(args):
    async with aiohttp.ClientSession() as session:
        async with session.ws_connect(args.url) as ws:
            robot = Robot(ws)
            listener = asyncio.create_task(robot.listen())
            await ws.send_json({"op": "subscribe", "topic": "/odom"})
            try:
                await robot.next_odom(3.0)
            except asyncio.TimeoutError:
                raise SystemExit("no /odom from the bridge: is it running, and connected to the robot?")

            print(f"mode: {args.mode}, {args.runs} run(s) at {args.speed} m/s, spec: stopped within {SPEC_S:.1f} s\n")
            results = []
            try:
                for i in range(args.runs):
                    speed = args.speed if i % 2 == 0 else -args.speed
                    r = await one_run(robot, speed, args.mode, max_drive_s=3.0)
                    r.update(run=i + 1, mode=args.mode, speed_ms=speed)
                    results.append(r)
                    if r["stop_s"] is None:
                        print(f"run {i + 1}: NOT STOPPED after {GIVE_UP_S:.0f} s (STOP sent)  FAIL")
                    else:
                        verdict = "pass" if r["stop_s"] <= SPEC_S else "FAIL"
                        print(f"run {i + 1}: stopped in {r['stop_s']:.2f} s, rolled {r['rolled_m'] * 100:.1f} cm"
                              f" (from {r['moving_ms']:+.2f} m/s)  {verdict}")
                    await robot.stop()
                    await asyncio.sleep(1.5)  # let it settle; STOP also blocks driving for a moment
            finally:
                await robot.stop()
                listener.cancel()

            times = [r["stop_s"] for r in results if r["stop_s"] is not None]
            if times:
                print(f"\nworst {max(times):.2f} s, mean {sum(times) / len(times):.2f} s over {len(times)} stopped run(s)")
            if args.csv:
                with open(args.csv, "w", newline="") as f:
                    w = csv.DictWriter(f, fieldnames=["run", "mode", "speed_ms", "moving_ms", "stop_s", "rolled_m"])
                    w.writeheader()
                    w.writerows(results)
                print(f"saved {args.csv}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--url", default="ws://localhost:9090/ws")
    ap.add_argument("--mode", choices=["lost", "release", "stop"], default="lost")
    ap.add_argument("--speed", type=float, default=0.2, help="m/s; Slow is 0.20, the spec's limit 0.31")
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--csv", help="save each run's result here")
    try:
        asyncio.run(main(ap.parse_args()))
    except KeyboardInterrupt:
        pass  # main's finally already sent STOP
