"""
SCOUT UGV01 bridge: lets the iPad app drive the Waveshare UGV01.

    iPad app  <-- WebSocket (rosbridge-style JSON) -->  this bridge  <-- JSON -->  UGV01 ESP32

The app subscribes to telemetry and publishes commands using rosbridge-style JSON.
The fixture server uses the same publish and subscribe envelopes.

Topics this bridge publishes (subscribe to them):
    /pose            geometry_msgs/msg/PoseWithCovarianceStamped   10 Hz
    /odom            nav_msgs/msg/Odometry                         10 Hz
    /battery_state   sensor_msgs/msg/BatteryState                  1 Hz

Topics this bridge listens to (publish to them):
    /cmd_vel         geometry_msgs/msg/Twist   linear.x m/s, angular.z rad/s
    /scout/stop      std_msgs/msg/Empty        stops the robot immediately

Safety:
    - Watchdog: if no /cmd_vel arrives for WATCHDOG_S (0.3 s), the robot is stopped.
      The app also sends one zero on release; the watchdog covers it if that is lost.
    - Speeds are capped at MAX_SPEED (1.0 m/s, the UGV01's listed top speed).
    - STOP is its own command and also blocks driving for STOP_HOLD_S, so a
      drive message already in flight can't restart the robot straight after STOP.
    - Every client disconnecting, and the bridge exiting, both stop the robot.

Run (from the repo root):
    python3 -m venv ugv01/.venv
    ugv01/.venv/bin/pip install -r ugv01/requirements.txt
    ugv01/.venv/bin/python ugv01/bridge/bridge.py                 # robot over Wi-Fi (UGV01_IP or 192.168.4.1)
    ugv01/.venv/bin/python ugv01/bridge/bridge.py --fake          # no robot: simulated UGV01
    ugv01/.venv/bin/python ugv01/bridge/bridge.py --serial /dev/ttyAMA0   # on the Pi (needs pyserial)

Clients connect to ws://<this-computer>:9090/ws  (or ws://<this-computer>:9090/).
Add --host 0.0.0.0 so an iPad on the same Wi-Fi can reach it.
"""

import argparse
import asyncio
import json
import logging
import math
import os
import time
import urllib.parse
import urllib.request

from aiohttp import WSMsgType, web

# ---- settings (check these on the real robot) ------------------------------
LOOP_HZ = 10          # how often the bridge reads the robot and sends a speed
# Stop if no /cmd_vel for this long: three missed commands at 10 Hz. A Wi-Fi
# gap longer than this while driving makes the robot pause, which is safe.
WATCHDOG_S = 0.3
STOP_HOLD_S = 0.5     # ignore drive commands for this long after STOP
MAX_SPEED = 1.0       # m/s cap per track. Raised from the 0.31 spec limit for the UGV01 (2026-11-30)
TRACK_WIDTH = 0.15    # m between track centres, measured on the UGV01 (2026-11-30)
YAW_SIGN = 1          # set to -1 if the app's robot turns the opposite way to the real one
# Where the robot's heading comes from:
#   "tracks" - add up turning from the difference between the two track speeds (default).
#              The IMU's yaw was seen snapping back to the starting direction after turns.
#   "imu"    - the yaw angle the driver board reports.
HEADING_SOURCE = "tracks"
TURN_SCALE = 1.0      # tracks slip when turning. Spin the robot one full turn and compare: if the
                      # app shows only 300 deg for a real 360, set this to 360 / 300 = 1.2
BATTERY_EMPTY_V = 9.0   # 3S Li-ion: robot may shut down near 9 V (Waveshare wiki)
BATTERY_FULL_V = 12.6

IMU_ENABLED = os.getenv("UGV_IMU") == "1"
TRACK_WIDTH = float(os.getenv("UGV_WIDTH", TRACK_WIDTH))
TURN_SCALE = float(os.getenv("UGV_TURN_SCALE", TURN_SCALE))
if not (0 < TRACK_WIDTH < math.inf and 0 < TURN_SCALE < math.inf):
    raise ValueError("invalid track calibration")


def parse_imu(raw, timestamp):
    """Keep unverified readings in firmware units until calibrated."""
    try:
        gyro = [float(raw["g" + axis]) for axis in "xyz"]
        accel = [float(raw["a" + axis]) for axis in "xyz"]
    except (KeyError, ValueError, TypeError):
        return None
    if not all(map(math.isfinite, gyro + accel)):
        return None
    return dict(timestamp=timestamp, gyro=gyro, accel=accel)


log = logging.getLogger("ugv01-bridge")


# ---- talking to the robot ----------------------------------------------------
class HttpRobot:
    """UGV01 over Wi-Fi: http://<ip>/js?json=<command>."""

    def __init__(self, ip):
        self.ip = ip

    def _send(self, cmd):
        query = urllib.parse.quote(json.dumps(cmd))
        with urllib.request.urlopen(f"http://{self.ip}/js?json={query}", timeout=0.5) as resp:
            return resp.read().decode("utf-8", errors="ignore").strip()

    def set_speed(self, left, right):
        self._send({"T": 1, "L": round(left, 3), "R": round(right, 3)})

    def feedback(self):
        msg = json.loads(self._send({"T": 130}))
        return msg if msg.get("T") == 1001 else None


class SerialRobot:
    """UGV01 over the Pi's GPIO serial port (115200 baud)."""

    def __init__(self, port):
        import serial  # only needed on the Pi
        self.ser = serial.Serial(port, 115200, timeout=0.012)

    def _write(self, cmd):
        self.ser.write((json.dumps(cmd) + "\n").encode("utf-8"))

    def set_speed(self, left, right):
        self._write({"T": 1, "L": round(left, 3), "R": round(right, 3)})

    def feedback(self):
        self.ser.reset_input_buffer()
        self._write({"T": 130})
        if IMU_ENABLED:
            self._write({"T": 126})
        tracks = imu = None
        deadline = time.time() + 0.065
        while time.time() < deadline:
            line = self.ser.readline()
            try:
                msg = json.loads(line.decode("utf-8", errors="ignore"))
            except ValueError:
                continue
            if msg.get("T") == 1001:
                tracks = msg
            elif "gx" in msg:
                imu = msg
            if tracks and (imu or not IMU_ENABLED):
                break
        if tracks and imu:
            tracks["imu"] = imu
        return tracks


class FakeRobot:
    """A pretend UGV01 for testing without hardware: tracks do what they're told."""

    def __init__(self):
        self.left = self.right = 0.0
        self.yaw = -34.0  # degrees, like the real robot's arbitrary starting heading
        self.volts = 11.6
        self.last = time.time()

    def set_speed(self, left, right):
        self._advance()
        self.left, self.right = left, right

    def feedback(self):
        self._advance()
        return {"T": 1001, "L": self.left, "R": self.right, "r": 0, "p": 0,
                "y": self.yaw, "temp": 40, "v": self.volts}

    def _advance(self):
        now = time.time()
        dt, self.last = now - self.last, now
        self.yaw += math.degrees((self.right - self.left) / TRACK_WIDTH * dt)
        self.yaw = (self.yaw + 180) % 360 - 180
        self.volts = max(BATTERY_EMPTY_V, self.volts - 0.0002 * dt)


# ---- the bridge -------------------------------------------------------------
def quaternion(theta):
    return {"x": 0.0, "y": 0.0, "z": math.sin(theta / 2), "w": math.cos(theta / 2)}


def stamp(t):
    return {"sec": int(t), "nanosec": int((t % 1) * 1e9)}


class Bridge:
    def __init__(self, robot):
        self.robot = robot
        self.clients = {}            # websocket -> set of subscribed topics
        self.cmd = (0.0, 0.0)        # (linear m/s, angular rad/s) from the last /cmd_vel
        self.cmd_time = 0.0          # when that arrived
        self.stopped_until = 0.0     # driving blocked until this time after STOP
        self.x = self.y = self.theta = 0.0
        self.yaw0 = None
        self.track_heading = 0.0
        self.last_heading_log = 0.0
        self.last_t = None
        self.v = self.w = 0.0
        self.volts = None
        self.robot_ok = False
        self.imu = None
        self.tracks = None

    def telemetry(self):
        fresh = self.robot_ok and self.last_t is not None and 0 <= time.time() - self.last_t < WATCHDOG_S
        return dict(timestamp=self.last_t, fresh=fresh, pose=[self.x, self.y, self.theta],
                    tracks=self.tracks if fresh else None, imu=self.imu if fresh else None,
                    odom=self.odom_msg(self.last_t) if fresh else None)

    # -- commands from the app --
    def on_cmd_vel(self, msg):
        if time.time() < self.stopped_until:
            return
        lin = float(msg.get("linear", {}).get("x", 0.0))
        ang = float(msg.get("angular", {}).get("z", 0.0))
        self.cmd = (lin, ang)
        self.cmd_time = time.time()

    def on_stop(self):
        log.info("STOP")
        self.cmd = (0.0, 0.0)
        self.cmd_time = 0.0
        self.stopped_until = time.time() + STOP_HOLD_S
        self._safe_speed(0.0, 0.0)

    def track_speeds(self):
        """Left/right speeds for the current command, or zero if the watchdog has tripped."""
        if time.time() - self.cmd_time > WATCHDOG_S:
            return 0.0, 0.0
        lin, ang = self.cmd
        left = lin - ang * TRACK_WIDTH / 2
        right = lin + ang * TRACK_WIDTH / 2
        scale = max(1.0, abs(left) / MAX_SPEED, abs(right) / MAX_SPEED)
        return left / scale, right / scale

    def _safe_speed(self, left, right):
        try:
            self.robot.set_speed(left, right)
            return True
        except Exception as e:  # noqa: BLE001 - a dropped request must not kill the loop
            log.warning("could not send speed: %s", e)
            return False

    # -- reading the robot --
    def update_pose(self, fb):
        now = time.time()
        dt = 0.0 if self.last_t is None else now - self.last_t
        if not 0 <= dt <= WATCHDOG_S:
            dt = 0.0
        self.tracks = [fb["L"], fb["R"]]
        self.imu = parse_imu(fb.get("imu", {}), now)
        if self.yaw0 is None:
            self.yaw0 = fb.get("y", 0)  # the robot's starting direction becomes 0 rad (+x)
        self.v = (fb["L"] + fb["R"]) / 2.0
        self.w = TURN_SCALE * (fb["R"] - fb["L"]) / TRACK_WIDTH

        # Both headings are kept, relative to the starting direction, so they can be compared.
        self.track_heading += self.w * dt
        imu_heading = math.radians(YAW_SIGN * (fb.get("y", 0) - self.yaw0))
        heading = self.track_heading if HEADING_SOURCE == "tracks" else imu_heading
        self.theta = math.atan2(math.sin(heading), math.cos(heading))

        self.x += self.v * math.cos(self.theta) * dt
        self.y += self.v * math.sin(self.theta) * dt
        self.last_t = now
        self.volts = fb.get("v")

        if now - self.last_heading_log >= 2.0:  # so the two sources can be compared in the terminal
            self.last_heading_log = now
            log.info("heading  tracks %+5.0f deg   imu %+5.0f deg   (using %s)",
                     math.degrees(math.atan2(math.sin(self.track_heading), math.cos(self.track_heading))),
                     math.degrees(math.atan2(math.sin(imu_heading), math.cos(imu_heading))),
                     HEADING_SOURCE)

    # -- messages to the app --
    def pose_msg(self, t):
        cov = [0.0] * 36
        cov[0] = cov[7] = 0.05     # rough: dead reckoning only, no corrections
        cov[35] = 0.05
        return {"header": {"stamp": stamp(t), "frame_id": "map"},
                "pose": {"pose": {"position": {"x": self.x, "y": self.y, "z": 0.0},
                                  "orientation": quaternion(self.theta)},
                         "covariance": cov}}

    def odom_msg(self, t):
        msg = self.pose_msg(t)
        msg["header"]["frame_id"] = "odom"
        msg["child_frame_id"] = "base_link"
        msg["twist"] = {"twist": {"linear": {"x": self.v, "y": 0.0, "z": 0.0},
                                  "angular": {"x": 0.0, "y": 0.0, "z": self.w}},
                        "covariance": [0.0] * 36}
        return msg

    def battery_msg(self, t):
        v = self.volts or 0.0
        pct = min(1.0, max(0.0, (v - BATTERY_EMPTY_V) / (BATTERY_FULL_V - BATTERY_EMPTY_V)))
        return {"header": {"stamp": stamp(t), "frame_id": ""}, "voltage": v,
                "percentage": pct, "present": self.volts is not None}

    async def publish(self, topic, msg):
        frame = {"op": "publish", "topic": topic, "msg": msg}
        for ws, topics in list(self.clients.items()):
            if topic in topics and not ws.closed:
                try:
                    await ws.send_json(frame)
                except ConnectionError:
                    pass

    def current(self, topic):
        t = time.time()
        return {"/pose": self.pose_msg, "/odom": self.odom_msg,
                "/battery_state": self.battery_msg}[topic](t)

    # -- main loop: read robot, send speed, publish --
    async def run(self):
        tick = 0
        period = 1.0 / LOOP_HZ
        while True:
            start = time.time()
            left, right = self.track_speeds()
            await asyncio.to_thread(self._safe_speed, left, right)
            try:
                fb = await asyncio.to_thread(self.robot.feedback)
            except Exception as e:  # noqa: BLE001
                fb = None
                if self.robot_ok:
                    log.warning("lost robot feedback: %s", e)
            if not isinstance(fb, dict) or not all(
                isinstance(fb.get(k), (float, int)) and math.isfinite(fb[k]) for k in ("L", "R")
            ):
                fb = None
            if fb is not None:
                if not self.robot_ok:
                    log.info("robot feedback OK (battery %.2f V)", fb.get("v", 0))
                self.robot_ok = True
                self.update_pose(fb)
                await self.publish("/pose", self.current("/pose"))
                await self.publish("/odom", self.current("/odom"))
                if tick % LOOP_HZ == 0:
                    await self.publish("/battery_state", self.current("/battery_state"))
            else:
                self.robot_ok = False
                self.last_t = None
            tick += 1
            await asyncio.sleep(max(0.0, period - (time.time() - start)))


PUBLISHED = {"/pose", "/odom", "/battery_state"}


async def telemetry(request):
    if request.remote not in ("127.0.0.1", "::1"):
        raise web.HTTPForbidden()
    return web.json_response(request.app["bridge"].telemetry())


async def websocket(request):
    bridge = request.app["bridge"]
    ws = web.WebSocketResponse(heartbeat=5)
    try:
        await ws.prepare(request)
    except ConnectionResetError:
        # The browser may cancel the handshake before becoming a controller.
        return web.Response(status=400)
    bridge.clients[ws] = set()
    log.info("app connected (%d client(s))", len(bridge.clients))
    try:
        async for incoming in ws:
            if incoming.type != WSMsgType.TEXT:
                continue
            try:
                message = json.loads(incoming.data)
            except ValueError:
                continue
            if not isinstance(message, dict):
                continue
            op, topic = message.get("op"), message.get("topic")
            if op == "subscribe" and topic in PUBLISHED:
                bridge.clients[ws].add(topic)
                if topic != "/battery_state" and not bridge.robot_ok:
                    continue
                await ws.send_json({"op": "publish", "topic": topic, "msg": bridge.current(topic)})
            elif op == "unsubscribe":
                bridge.clients[ws].discard(topic)
            elif op == "publish" and topic == "/cmd_vel":
                bridge.on_cmd_vel(message.get("msg") or {})
            elif op == "publish" and topic == "/scout/stop":
                bridge.on_stop()
            # "advertise" and anything else: accepted and ignored, like rosbridge would allow.
    finally:
        bridge.clients.pop(ws, None)
        log.info("app disconnected (%d client(s))", len(bridge.clients))
        bridge.on_stop()
    return ws


async def start_loop(app):
    app["loop_task"] = asyncio.create_task(app["bridge"].run())


async def stop_loop(app):
    app["loop_task"].cancel()
    await asyncio.gather(app["loop_task"], return_exceptions=True)
    app["bridge"].on_stop()


def main():
    parser = argparse.ArgumentParser(description="SCOUT UGV01 bridge")
    parser.add_argument("--host", default=os.getenv("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", "9090")))
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--ip", default=os.getenv("UGV01_IP", "192.168.4.1"),
                       help="robot IP for Wi-Fi control (default: UGV01_IP or 192.168.4.1)")
    group.add_argument("--serial", help="serial port on the Pi, e.g. /dev/ttyAMA0")
    group.add_argument("--fake", action="store_true", help="simulate the robot")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    if args.fake:
        robot, where = FakeRobot(), "a simulated robot"
    elif args.serial:
        robot, where = SerialRobot(args.serial), f"serial {args.serial}"
    else:
        robot, where = HttpRobot(args.ip), f"http://{args.ip}"
    log.info("bridge: %s  <->  ws://%s:%d/ws", where, args.host, args.port)

    app = web.Application()
    app["bridge"] = Bridge(robot)
    app.router.add_get("/telemetry", telemetry)
    app.router.add_get("/ws", websocket)
    app.router.add_get("/", websocket)  # roslibjs connects to the root path by default
    app.on_startup.append(start_loop)
    app.on_cleanup.append(stop_loop)
    web.run_app(app, host=args.host, port=args.port, print=None)


if __name__ == "__main__":
    main()
