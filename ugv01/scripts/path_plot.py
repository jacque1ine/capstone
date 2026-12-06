"""Plot the UGV01's dead-reckoned path and save it to a timestamped CSV.

Run python3 ugv01/scripts/path_plot.py [robot-ip]. With the plot focused, hold
the arrows to drive, space to stop, R to reset the path or Q to quit.
"""

import csv
import json
import math
import os
import sys
import time

import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation

if __package__:
    from .ugv_http import robot_address, send_command
else:
    from ugv_http import robot_address, send_command

ROBOT_IP = robot_address(sys.argv[1:])
DRIVE_SPEED = 0.15   # m/s per track when driving straight
TURN_SPEED = 0.12    # m/s per track (opposite directions) when turning on the spot
UPDATE_MS = 100      # 10 updates a second
YAW_SIGN = 1         # set to -1 if the drawn path turns the opposite way to the robot


def send(cmd, timeout=1.0):
    return send_command(ROBOT_IP, cmd, timeout=timeout)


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

    left, right = drive_command()
    try:
        send({"T": 1, "L": left, "R": right})
    except OSError:
        pass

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


if __name__ == "__main__":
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
