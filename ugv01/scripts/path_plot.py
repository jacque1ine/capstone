"""Plot the UGV01's dead-reckoned path and save it to a timestamped CSV.

Run python3 ugv01/scripts/path_plot.py [robot-ip]. With the plot focused, hold
the arrows to drive, space to stop, R to reset the path or Q to quit.
"""

import csv
import json
import math
import sys
import time
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation

if __package__:
    from .ugv_http import robot_address, send_command
else:
    from ugv_http import robot_address, send_command

DRIVE_SPEED = 0.15  # m/s per track
TURN_SPEED = 0.12
UPDATE_MS = 100
YAW_SIGN = 1  # Set to -1 if positive IMU yaw turns the plot the wrong way.


class PathPlot:
    def __init__(self, host):
        self.host = host
        self.held = set()
        self.rows = []
        self.feedback = None
        self.heading_arrow = None
        self.reset_path()

        self.fig, self.ax = plt.subplots(figsize=(7, 7))
        self.ax.set_title("UGV01 path (dead reckoning)  |  arrows: drive, space: stop, r: reset, q: quit")
        self.ax.set_xlabel("x (m)")
        self.ax.set_ylabel("y (m)")
        self.ax.set_aspect("equal")
        self.ax.grid(True, alpha=0.3)
        self.trail, = self.ax.plot([], [], "-", lw=2, color="tab:orange")
        self.ax.plot(0, 0, "o", color="tab:blue", label="start")
        self.status = self.ax.text(0.02, 0.98, "", transform=self.ax.transAxes,
                                   va="top", family="monospace", fontsize=9)
        self.ax.legend(loc="lower right")

    def reset_path(self):
        self.xs, self.ys = [0.0], [0.0]
        self.heading = 0.0
        self.initial_yaw = None
        self.last_update = None

    def drive_command(self):
        forward = ("up" in self.held) - ("down" in self.held)
        turn = ("left" in self.held) - ("right" in self.held)
        if forward:
            return DRIVE_SPEED * forward, DRIVE_SPEED * forward
        if turn:
            return -TURN_SPEED * turn, TURN_SPEED * turn
        return 0.0, 0.0

    def set_tracks(self, left, right):
        try:
            send_command(self.host, {"T": 1, "L": left, "R": right}, timeout=1)
        except OSError:
            pass

    def read_feedback(self):
        try:
            result = json.loads(send_command(self.host, {"T": 130}, timeout=1))
            return result if isinstance(result, dict) and result.get("T") == 1001 else None
        except (OSError, ValueError):
            return None

    def record(self, feedback, now, timestamp):
        if self.initial_yaw is None:
            self.initial_yaw = feedback["y"]
        self.heading = (YAW_SIGN * (feedback["y"] - self.initial_yaw) + 180) % 360 - 180
        if self.last_update is not None:
            distance = (feedback["L"] + feedback["R"]) / 2 * (now - self.last_update)
            angle = math.radians(self.heading)
            self.xs.append(self.xs[-1] + distance * math.cos(angle))
            self.ys.append(self.ys[-1] + distance * math.sin(angle))
        self.last_update = now
        self.feedback = feedback
        self.rows.append((round(timestamp, 3), self.xs[-1], self.ys[-1], self.heading,
                          feedback.get("L"), feedback.get("R"), feedback.get("v")))

    def update(self, _frame):
        now, timestamp = time.monotonic(), time.time()
        self.set_tracks(*self.drive_command())
        feedback = self.read_feedback()
        if feedback is not None:
            self.record(feedback, now, timestamp)

        self.trail.set_data(self.xs, self.ys)
        if self.heading_arrow is not None:
            self.heading_arrow.remove()
        x, y = self.xs[-1], self.ys[-1]
        angle = math.radians(self.heading)
        self.heading_arrow = self.ax.annotate(
            "", xy=(x + 0.15 * math.cos(angle), y + 0.15 * math.sin(angle)),
            xytext=(x, y), arrowprops=dict(arrowstyle="-|>", color="tab:orange", lw=2))
        span = max(1.0, max(map(abs, self.xs + self.ys)) + 0.5)
        self.ax.set_xlim(-span, span)
        self.ax.set_ylim(-span, span)

        reading = self.feedback
        if reading is None:
            self.status.set_text("No feedback from robot. Check Wi-Fi.")
        else:
            self.status.set_text(
                f"x={x:+.2f} m  y={y:+.2f} m  heading={self.heading:+.0f} deg\n"
                f"L={reading['L']:+.2f}  R={reading['R']:+.2f} m/s  battery={reading.get('v', 0):.2f} V")
        return self.trail, self.status

    def on_press(self, event):
        if event.key in ("up", "down", "left", "right"):
            self.held.add(event.key)
        elif event.key == " ":
            self.held.clear()
            self.set_tracks(0, 0)
        elif event.key == "r":
            self.reset_path()
        elif event.key == "q":
            plt.close(self.fig)

    def on_release(self, event):
        # macOS key repeat can send release/press pairs between updates.
        self.held.discard(event.key)


def save_log(rows):
    if not rows:
        return
    directory = Path(__file__).resolve().parents[1] / "logs"
    directory.mkdir(exist_ok=True)
    path = directory / time.strftime("path_%Y%m%d_%H%M%S.csv")
    with path.open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["time", "x_m", "y_m", "heading_deg", "L", "R", "volts"])
        writer.writerows(rows)
    print(f"Saved path to {path}")


def main():
    for key in ("keymap.quit", "keymap.home", "keymap.back", "keymap.forward"):
        plt.rcParams[key] = []
    plot = PathPlot(robot_address(sys.argv[1:]))
    plot.fig.canvas.mpl_connect("key_press_event", plot.on_press)
    plot.fig.canvas.mpl_connect("key_release_event", plot.on_release)
    # Matplotlib requires a live reference for the lifetime of the animation.
    _animation = FuncAnimation(plot.fig, plot.update, interval=UPDATE_MS, cache_frame_data=False)
    print(f"Talking to robot at {plot.host}. Click the plot window, then use the arrow keys.")
    try:
        plt.show()
    finally:
        plot.set_tracks(0, 0)
        save_log(plot.rows)


if __name__ == "__main__":
    main()
