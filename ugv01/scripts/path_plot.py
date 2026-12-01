"""
Drive the UGV01 from your laptop and watch its path drawn live (dead reckoning).

How it works:
  About 10 times a second it asks the robot for feedback ({"T":130}), which returns
      {"T":1001, "L": left speed, "R": right speed, "y": yaw (degrees), "v": battery volts, ...}
  It then moves an estimated position forward by  average speed x time step,
  in the direction of the yaw, and draws the trail.

Controls (click the plot window first so it has keyboard focus):
  Arrow keys   hold to drive (up/down = forward/back, left/right = turn on the spot)
  Space        stop
  r            reset the path to (0, 0) facing right
  q            quit (the robot is stopped on exit)

Setup:
  pip install matplotlib
  Connect to the robot's "UGV" Wi-Fi (or pass the robot's IP on your network).
  Run:  python3 ugv01/scripts/path_plot.py [robot-ip]

The path is also saved to ugv01/logs/path_<time>.csv when you quit.

Things to check on the first run (and note in ugv01/README.md):
  - Do "L" and "R" in the feedback show the tracks' measured speeds while driving,
    or stay at 0 / just echo the command? Drive forward and watch the printed values.
  - Which way is positive yaw? Turn left and see whether "y" goes up or down.
    If the drawn path turns the wrong way, set YAW_SIGN = -1 below.
"""

import csv
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation

# Robot address: command-line argument, else the UGV01_IP environment variable, else the robot's own hotspot.
ROBOT_IP = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UGV01_IP", "192.168.4.1")

DRIVE_SPEED = 0.15   # m/s per track when driving straight
TURN_SPEED = 0.12    # m/s per track (opposite directions) when turning on the spot
UPDATE_MS = 100      # 10 updates a second
YAW_SIGN = 1         # set to -1 if the drawn path turns the opposite way to the robot


def send(cmd, timeout=1.0):
    query = urllib.parse.quote(json.dumps(cmd))
    with urllib.request.urlopen(f"http://{ROBOT_IP}/js?json={query}", timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore").strip()


def get_feedback():
    """Return the T=1001 feedback dict, or None if the robot didn't answer."""
    try:
        msg = json.loads(send({"T": 130}))
        return msg if msg.get("T") == 1001 else None
    except (OSError, ValueError):
        return None


def stop():
    try:
        send({"T": 1, "L": 0, "R": 0})
    except OSError:
        pass


# ---- state ----------------------------------------------------------------
held = set()        # arrow keys currently held
xs, ys = [0.0], [0.0]
log_rows = []       # (time, x, y, heading_deg, L, R, volts)
state = {"x": 0.0, "y": 0.0, "yaw0": None, "heading": 0.0, "last_t": None, "fb": None}


def reset_path():
    state.update(x=0.0, y=0.0, yaw0=None, heading=0.0, last_t=None)
    xs[:] = [0.0]
    ys[:] = [0.0]


def drive_command():
    """Track speeds for whichever arrow keys are held (hold-to-drive)."""
    fwd = ("up" in held) - ("down" in held)
    turn = ("left" in held) - ("right" in held)
    if fwd:
        return DRIVE_SPEED * fwd, DRIVE_SPEED * fwd
    if turn:
        return -TURN_SPEED * turn, TURN_SPEED * turn  # left key: left track back, right track forward
    return 0.0, 0.0


# ---- plot -----------------------------------------------------------------
fig, ax = plt.subplots(figsize=(7, 7))
ax.set_title("UGV01 path (dead reckoning)  |  arrows: drive, space: stop, r: reset, q: quit")
ax.set_xlabel("x (m)")
ax.set_ylabel("y (m)")
ax.set_aspect("equal")
ax.grid(True, alpha=0.3)
(trail,) = ax.plot([], [], "-", lw=2, color="tab:orange")
ax.plot(0, 0, "o", color="tab:blue", label="start")
heading_arrow = [None]
status = ax.text(0.02, 0.98, "", transform=ax.transAxes, va="top", family="monospace", fontsize=9)
ax.legend(loc="lower right")


def update(_frame):
    now = time.time()

    # 1. Drive (resent every tick while a key is held, like the app's 10 Hz rule).
    left, right = drive_command()
    try:
        send({"T": 1, "L": left, "R": right})
    except OSError:
        pass

    # 2. Read feedback and integrate the pose.
    fb = get_feedback()
    if fb is not None:
        if state["yaw0"] is None:
            state["yaw0"] = fb["y"]  # treat the starting direction as "facing right" (0 deg)
        heading = YAW_SIGN * (fb["y"] - state["yaw0"])
        heading = (heading + 180) % 360 - 180
        state["heading"] = heading

        if state["last_t"] is not None:
            dt = now - state["last_t"]
            v = (fb["L"] + fb["R"]) / 2.0
            th = math.radians(heading)
            state["x"] += v * math.cos(th) * dt
            state["y"] += v * math.sin(th) * dt
            xs.append(state["x"])
            ys.append(state["y"])
        state["last_t"] = now
        state["fb"] = fb
        log_rows.append((round(now, 3), state["x"], state["y"], heading,
                         fb.get("L"), fb.get("R"), fb.get("v")))

    # 3. Redraw.
    trail.set_data(xs, ys)
    if heading_arrow[0] is not None:
        heading_arrow[0].remove()
    th = math.radians(state["heading"])
    heading_arrow[0] = ax.annotate(
        "", xy=(state["x"] + 0.15 * math.cos(th), state["y"] + 0.15 * math.sin(th)),
        xytext=(state["x"], state["y"]),
        arrowprops=dict(arrowstyle="-|>", color="tab:orange", lw=2))

    span = max(1.0, max(map(abs, xs + ys)) + 0.5)
    ax.set_xlim(-span, span)
    ax.set_ylim(-span, span)

    f = state["fb"]
    if f is None:
        status.set_text("No feedback from robot. Check Wi-Fi.")
    else:
        status.set_text(
            f"x={state['x']:+.2f} m  y={state['y']:+.2f} m  heading={state['heading']:+.0f} deg\n"
            f"L={f['L']:+.2f}  R={f['R']:+.2f} m/s  battery={f.get('v', 0):.2f} V")
    return trail, status


def on_press(event):
    if event.key in ("up", "down", "left", "right"):
        held.add(event.key)
    elif event.key == " ":
        held.clear()
        stop()
    elif event.key == "r":
        reset_path()
    elif event.key == "q":
        plt.close(fig)


def on_release(event):
    # No stop here: the next tick (within 0.1 s) sends zero speed when no key is held.
    # Stopping on every release would make the robot stutter, because macOS key
    # auto-repeat sends release/press pairs while a key is held down.
    held.discard(event.key)


def save_log():
    if not log_rows:
        return
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "logs")
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, time.strftime("path_%Y%m%d_%H%M%S.csv"))
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["time", "x_m", "y_m", "heading_deg", "L", "R", "volts"])
        w.writerows(log_rows)
    print(f"Saved path to {os.path.normpath(path)}")


# Matplotlib uses some keys as shortcuts (e.g. 'q' quits, 'r' resets the view); ours replace them.
for key in ("keymap.quit", "keymap.home", "keymap.back", "keymap.forward"):
    plt.rcParams[key] = []

fig.canvas.mpl_connect("key_press_event", on_press)
fig.canvas.mpl_connect("key_release_event", on_release)
anim = FuncAnimation(fig, update, interval=UPDATE_MS, cache_frame_data=False)

print(f"Talking to robot at {ROBOT_IP}. Click the plot window, then use the arrow keys.")
try:
    plt.show()
finally:
    stop()
    save_log()
