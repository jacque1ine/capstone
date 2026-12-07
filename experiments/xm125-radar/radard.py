#!/usr/bin/env python3
"""Radar server for the Raspberry Pi: reads the XM125 and serves what it sees as JSON.

This is what the SCOUT app's Radar page talks to (app/frontend/src/robot/PiRadarFeed.ts).
It is the headless twin of radar_map.py: same detection and vital-sign code, no window.

    python radard.py                       # real sensor on /dev/ttyUSB0, port 8001
    python radard.py --simulate            # two fake people, no hardware
    python radard.py --port /dev/ttyUSB1   # if the robot's ESP took ttyUSB0

    GET /api/radar   ->  the latest reading (see snapshot() for the fields)

Distances are metres, rates are per minute, times are seconds.
"""

from __future__ import annotations

import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

from tracking import Tracker
from xm125 import FOV_HALF_ANGLE_DEG, open_sensor

# How long a person must hold still before each reading can be trusted.
SETTLE_S = {"breathing": 10.0, "pulse": 15.0}
# Peak-to-background ratio a rhythm needs before it is reported as reliable.
MIN_QUALITY = {"breathing": 5.0, "pulse": 6.0}
# Fixed echoes this far above the detection floor are drawn at full strength.
STRUCTURE_SPAN_DB = 35.0


class Radar:
    """Runs the sensor on its own thread and keeps the latest reading ready to serve."""

    def __init__(self, args):
        self.args = args
        self.lock = threading.Lock()
        self.reading: dict = {"status": "starting", "people": [], "structures": []}
        self.updated = time.time()
        self.range_m = {"near": args.start, "far": args.end}

    def run(self) -> None:
        while True:
            try:
                self._session()
            except Exception as e:  # sensor unplugged, port busy, link dead: keep trying
                print(f"radar stopped ({e!r:.120}); retrying in 3 s", flush=True)
                self._publish({"status": "reconnecting", "people": [], "structures": []})
                time.sleep(3.0)

    def _session(self) -> None:
        point_m, fs, sweeps, frames, close = open_sensor(self.args)
        self.range_m = {"near": round(float(point_m[0]), 2), "far": round(float(point_m[-1]), 2)}
        tracker = Tracker(point_m, fs, sweeps, threshold_db=self.args.threshold,
                          fwhm_m=self.args.fwhm_m)
        last = 0.0
        try:
            for frame in frames:
                if frame is None:  # frames were lost while the link reconnected
                    tracker.gap()
                    continue
                tracker.add_frame(frame)
                if tracker.t - last >= 0.5:
                    last = tracker.t
                    self._publish(self._describe(tracker, tracker.update()))
        finally:
            close()

    def _describe(self, tracker: Tracker, tracks) -> dict:
        now = tracker.t
        people = []
        for tr in tracks:
            still_s = now - tr.still_since
            moving = still_s < 4.0 and now - tr.born > 4.0
            people.append({
                "id": tr.id,
                "distance_m": round(tr.dist, 2),
                "moving": moving,
                "still_s": round(still_s, 1),
                "breathing": None if moving else self._vital(tr.breath, "breathing"),
                "pulse": None if moving else self._vital(tr.pulse, "pulse"),
            })
        floor = tracker.static_threshold_db
        structures = [
            {
                "distance_m": round(d, 2),
                "strength": round(float(np.clip(
                    (tracker.static_db[int(np.argmin(np.abs(tracker.point_m - d)))] - floor)
                    / STRUCTURE_SPAN_DB, 0.0, 1.0)), 2),
            }
            for d in tracker.surfaces
            # a person reflects steadily too; do not also report them as a wall
            if all(abs(d - tr.dist) > 0.3 for tr in tracks)
        ]
        return {"status": "warming_up" if now < 4.0 else "live",
                "people": people, "structures": structures}

    @staticmethod
    def _vital(value, name: str):
        if value is None:
            return None
        return {"per_min": round(value[0], 1), "reliable": bool(value[1] >= MIN_QUALITY[name])}

    def _publish(self, reading: dict) -> None:
        with self.lock:
            self.reading = reading
            self.updated = time.time()

    def snapshot(self) -> dict:
        with self.lock:
            return {
                "sensor": "xm125",
                "simulated": bool(self.args.simulate),
                # seconds since the sensor last produced a reading: grows if it stalls
                "age_s": round(time.time() - self.updated, 2),
                "range_m": self.range_m,
                # the radar knows distance, not direction: this is how wide its view is
                "beam_deg": 2 * FOV_HALF_ANGLE_DEG,
                "settle_s": SETTLE_S,
                **self.reading,
            }


def make_handler(radar: Radar):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            # Tailscale Funnel may mount this under /radar; accept it either way.
            path = self.path.split("?")[0].rstrip("/")
            if path.startswith("/radar"):
                path = path[len("/radar"):]
            if path == "/api/radar":
                self._send(200, radar.snapshot())
            elif path == "":
                self._send(200, {"service": "radard", "reading": "/api/radar"})
            else:
                self._send(404, {"error": "not found"})

        def _send(self, code: int, body: dict) -> None:
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            # The app is served from another address (GitHub Pages, the dev server).
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):  # one line per poll would fill the journal
            pass

    return Handler


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", default="/dev/ttyUSB0", help="the XM125's serial port")
    ap.add_argument("--listen", type=int, default=8001, help="HTTP port to serve on")
    ap.add_argument("--simulate", action="store_true", help="two fake people, no hardware")
    ap.add_argument("--start", type=float, default=0.3, help="nearest distance watched (m)")
    ap.add_argument("--end", type=float, default=6.0, help="farthest distance watched (m)")
    ap.add_argument("--sweeps", type=int, default=2)
    ap.add_argument("--threshold", type=float, default=10.0,
                    help="movement needed to count as a person, dB above noise")
    args = ap.parse_args()
    args.fast = False

    radar = Radar(args)
    threading.Thread(target=radar.run, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", args.listen), make_handler(radar))
    print(f"radard: serving http://0.0.0.0:{args.listen}/api/radar", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
