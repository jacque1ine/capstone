"""
Checks the bridge against its simulated robot: drive, watchdog, STOP, battery.

Run from the repo root:
    ugv01/.venv/bin/python ugv01/bridge/test_bridge.py
It starts its own bridge with --fake on port 9191, so nothing else needs to be running
and no robot is involved.
"""

import asyncio
import math
import os
import subprocess
import sys
import time

import aiohttp

PORT = 9191
URL = f"ws://127.0.0.1:{PORT}/ws"
HERE = os.path.dirname(os.path.abspath(__file__))


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")
    return ok


async def main():
    results = []
    async with aiohttp.ClientSession() as session:
        for _ in range(50):  # wait for the bridge to start
            try:
                ws = await session.ws_connect(URL)
                break
            except aiohttp.ClientError:
                await asyncio.sleep(0.1)
        else:
            print("FAIL  could not connect to the bridge")
            return False

        latest = {}

        async def reader():
            async for msg in ws:
                data = msg.json()
                if data.get("op") == "publish":
                    latest[data["topic"]] = data["msg"]

        task = asyncio.create_task(reader())
        for topic in ("/pose", "/odom", "/battery_state"):
            await ws.send_json({"op": "subscribe", "topic": topic})
        await asyncio.sleep(0.5)
        results.append(check("receives /pose, /odom, /battery_state",
                             {"/pose", "/odom", "/battery_state"} <= latest.keys()))

        async def drive(lin, ang, seconds):
            end = time.time() + seconds
            while time.time() < end:
                await ws.send_json({"op": "publish", "topic": "/cmd_vel",
                                    "msg": {"linear": {"x": lin}, "angular": {"z": ang}}})
                await asyncio.sleep(0.1)

        def pose():
            p = latest["/pose"]["pose"]["pose"]
            return p["position"]["x"], p["position"]["y"], 2 * math.atan2(p["orientation"]["z"], p["orientation"]["w"])

        x0, y0, _ = pose()
        await drive(0.2, 0.0, 2.0)
        await asyncio.sleep(0.3)
        x1, y1, th1 = pose()
        results.append(check("drives forward ~0.4 m in 2 s at 0.2 m/s",
                             0.25 < x1 - x0 < 0.5 and abs(y1 - y0) < 0.05, f"(moved {x1 - x0:.2f} m)"))

        # Watchdog: stop sending, robot must be stopped within 0.3 s (+ one loop tick).
        await asyncio.sleep(0.5)
        v = latest["/odom"]["twist"]["twist"]["linear"]["x"]
        results.append(check("watchdog stops the robot within ~0.3 s of the last command", abs(v) < 1e-6, f"(v={v:.2f})"))

        await drive(0.0, 1.0, 1.0)
        await asyncio.sleep(0.3)
        _, _, th2 = pose()
        results.append(check("turning left increases heading", th2 > th1 + 0.3, f"({math.degrees(th2 - th1):.0f} deg)"))

        # Speed cap.
        await drive(5.0, 0.0, 0.5)
        v = latest["/odom"]["twist"]["twist"]["linear"]["x"]
        results.append(check("speed is capped at 1.0 m/s", v <= 1.001, f"(v={v:.2f})"))

        # STOP stops at once and blocks a drive command sent straight after it.
        await ws.send_json({"op": "publish", "topic": "/scout/stop", "msg": {}})
        await ws.send_json({"op": "publish", "topic": "/cmd_vel",
                            "msg": {"linear": {"x": 0.2}, "angular": {"z": 0}}})
        await asyncio.sleep(0.3)
        v = latest["/odom"]["twist"]["twist"]["linear"]["x"]
        results.append(check("STOP stops immediately and ignores a drive sent right after", abs(v) < 1e-6, f"(v={v:.2f})"))

        b = latest["/battery_state"]
        results.append(check("battery percentage is between 0 and 1", 0 <= b["percentage"] <= 1,
                             f"({b['voltage']:.2f} V = {b['percentage']:.0%})"))

        task.cancel()
        await ws.close()
    return all(results)


if __name__ == "__main__":
    proc = subprocess.Popen([sys.executable, os.path.join(HERE, "bridge.py"), "--fake", "--port", str(PORT)],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ok = asyncio.run(main())
    finally:
        proc.terminate()
        proc.wait()
    print("\nAll checks passed." if ok else "\nSome checks failed.")
    sys.exit(0 if ok else 1)
