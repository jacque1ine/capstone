"""Check the UGV01's heading: does a left turn increase it, and by the right amount?

    ugv01/.venv/bin/python ugv01/scripts/turn_check.py                  # left and right, 90° each
    ugv01/.venv/bin/python ugv01/scripts/turn_check.py --angle 180 --runs 2
    ugv01/.venv/bin/python ugv01/scripts/turn_check.py --no-ask         # direction only, no measuring

Each run spins the robot on the spot until the bridge's /pose heading has changed
by --angle, stops it, and reads where the heading settled.

Direction: a left turn (positive angular.z) must increase the heading (ROS: yaw
is anticlockwise-positive), and a right turn must decrease it.

Accuracy needs a reference the bridge does not use. Before each run, put a strip
of tape on the floor along the robot's side; after it stops, measure the angle
between the tape and the robot's side (a protractor, or a phone's compass or
level app before and after) and type it in. The script compares the two.

The heading comes from the tracks or the IMU, whichever HEADING_SOURCE the
bridge uses; the bridge's terminal logs both every 2 s.
"""

import argparse
import asyncio
import csv
import math
import time

import aiohttp

SETTLE_S = 1.0     # wait after stopping, so any coasting shows in the heading
GIVE_UP_S = 15.0   # heading never reached the target: stop and report


def yaw(q):
    return math.atan2(2 * (q["w"] * q["z"] + q["x"] * q["y"]), 1 - 2 * (q["y"] ** 2 + q["z"] ** 2))


def wrap(a):
    return math.atan2(math.sin(a), math.cos(a))


class Robot:
    def __init__(self, ws):
        self.ws = ws
        self.heading = None
        self.turned = 0.0  # unwrapped, so turns past 180° still add up
        self.new_pose = asyncio.Event()

    async def listen(self):
        async for msg in self.ws:
            if msg.type != aiohttp.WSMsgType.TEXT:
                continue
            data = msg.json()
            if data.get("op") == "publish" and data.get("topic") == "/pose":
                h = yaw(data["msg"]["pose"]["pose"]["orientation"])
                if self.heading is not None:
                    self.turned += wrap(h - self.heading)
                self.heading = h
                self.new_pose.set()

    async def send(self, topic, msg):
        await self.ws.send_json({"op": "publish", "topic": topic, "msg": msg})

    async def spin(self, rate):
        await self.send("/cmd_vel", {"linear": {"x": 0.0}, "angular": {"z": rate}})

    async def stop(self):
        await self.spin(0.0)
        await self.send("/scout/stop", {})


async def one_run(robot, direction, angle, rate):
    start = robot.turned
    target = math.radians(angle)
    t0 = time.monotonic()
    while abs(robot.turned - start) < target:
        if time.monotonic() - t0 > GIVE_UP_S:
            await robot.stop()
            return None  # heading never changed enough
        await robot.spin(direction * rate)
        await asyncio.sleep(0.1)
    await robot.stop()
    await asyncio.sleep(SETTLE_S)
    return math.degrees(robot.turned - start)


def ask_measured(name):
    while True:
        text = input(f"  measured {name} turn in degrees (Enter to skip): ").strip()
        if not text:
            return None
        try:
            return abs(float(text))
        except ValueError:
            print("  a number, please")


async def main(args):
    async with aiohttp.ClientSession() as session:
        async with session.ws_connect(args.url) as ws:
            robot = Robot(ws)
            listener = asyncio.create_task(robot.listen())
            await ws.send_json({"op": "subscribe", "topic": "/pose"})
            try:
                await asyncio.wait_for(robot.new_pose.wait(), 3.0)
            except asyncio.TimeoutError:
                raise SystemExit("no /pose from the bridge: is it running, and connected to the robot?")

            print(f"{args.runs} run(s) each way, {args.angle:.0f}° at {args.rate} rad/s\n")
            results = []
            try:
                for i in range(args.runs):
                    for name, direction in (("left", 1), ("right", -1)):
                        if not args.no_ask:
                            await asyncio.to_thread(input, f"run {i + 1} {name}: line up the tape, then press Enter")
                        reported = await one_run(robot, direction, args.angle, args.rate)
                        if reported is None:
                            print(f"run {i + 1} {name}: heading never changed by {args.angle:.0f}° "
                                  f"in {GIVE_UP_S:.0f} s (stopped)  FAIL")
                            results.append({"run": i + 1, "turn": name})
                            continue
                        right_way = reported > 0 if direction > 0 else reported < 0
                        print(f"run {i + 1} {name}: heading {reported:+.1f}°  "
                              f"{'correct direction' if right_way else 'WRONG DIRECTION'}")
                        row = {"run": i + 1, "turn": name, "reported_deg": round(reported, 1),
                               "direction_ok": right_way}
                        if not args.no_ask:
                            measured = await asyncio.to_thread(ask_measured, name)
                            if measured is not None:
                                error = abs(reported) - measured
                                row.update(measured_deg=measured, error_deg=round(error, 1))
                                print(f"  heading error {error:+.1f}° ({error / measured * 100:+.0f}%)")
                        results.append(row)
            finally:
                await robot.stop()
                listener.cancel()

            errors = [r["error_deg"] for r in results if "error_deg" in r]
            directions = [r["direction_ok"] for r in results if "direction_ok" in r]
            print()
            if directions:
                print(f"direction: {sum(directions)}/{len(directions)} correct")
            if errors:
                print(f"heading error: worst {max(errors, key=abs):+.1f}°, "
                      f"mean {sum(errors) / len(errors):+.1f}° over {len(errors)} measured turn(s)")
                print("(positive: the heading says it turned more than it did; "
                      "a steady error can be fixed with TURN_SCALE in bridge.py)")
            if args.csv:
                with open(args.csv, "w", newline="") as f:
                    w = csv.DictWriter(f, fieldnames=["run", "turn", "reported_deg", "direction_ok",
                                                      "measured_deg", "error_deg"])
                    w.writeheader()
                    w.writerows(results)
                print(f"saved {args.csv}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--url", default="ws://localhost:9090/ws")
    ap.add_argument("--angle", type=float, default=90.0, help="degrees per turn")
    ap.add_argument("--rate", type=float, default=1.0, help="spin speed, rad/s")
    ap.add_argument("--runs", type=int, default=1, help="runs each way")
    ap.add_argument("--no-ask", action="store_true", help="check direction only, no measuring")
    ap.add_argument("--csv", help="save each turn's result here")
    try:
        asyncio.run(main(ap.parse_args()))
    except KeyboardInterrupt:
        pass  # main's finally already sent STOP
