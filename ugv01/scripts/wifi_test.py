"""
SCOUT starter script (no Raspberry Pi needed): control the UGV01 from your laptop over Wi-Fi.

The robot's ESP32 runs a small web server. Any JSON command can be sent as:
    http://<robot-ip>/js?json=<command>

What it does:
  1. Asks the robot for its base feedback ({"T":130}) and IMU data ({"T":126})
     and prints the raw replies, so you can see which fields your firmware reports.
  2. Drives forward slowly for 1 second, then stops.
  3. Writes "SCOUT online" on the robot's OLED screen.

Before running:
  - Turn the robot on and connect your laptop to its Wi-Fi hotspot "UGV" (password 12345678).
    (Your laptop loses internet while connected to it.)
  - PUT THE ROBOT ON A BLOCK SO THE TRACKS ARE OFF THE GROUND for the first run.
  - No installs needed: this uses only Python's standard library.

Run:  python3 wifi_test.py            (uses the default hotspot IP 192.168.4.1)
      python3 wifi_test.py 10.0.0.42  (if the robot joined your own network instead)
"""

import json
import os
import sys
import time
import urllib.parse
import urllib.request

# Robot address: command-line argument, else the UGV01_IP environment variable, else the robot's own hotspot.
ROBOT_IP = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UGV01_IP", "192.168.4.1")
FORWARD_SPEED = 0.15   # m/s per track; keep it slow while testing
DRIVE_SECONDS = 1.0


def send(cmd, timeout=2.0):
    """Send one JSON command to the robot and return its reply as text."""
    query = urllib.parse.quote(json.dumps(cmd))
    url = f"http://{ROBOT_IP}/js?json={query}"
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore").strip()


def stop():
    send({"T": 1, "L": 0, "R": 0})


def main():
    print(f"Talking to robot at {ROBOT_IP}...")

    try:
        print("\n1) Base feedback {\"T\":130}:")
        print(send({"T": 130}))
        print("\n   IMU data {\"T\":126}:")
        print(send({"T": 126}))
    except OSError as e:
        print(f"Could not reach the robot: {e}")
        print("Check that the robot is on and your laptop is connected to its 'UGV' Wi-Fi.")
        return

    print(f"\n2) Driving forward at {FORWARD_SPEED} m/s for {DRIVE_SECONDS} s...")
    try:
        start = time.time()
        while time.time() - start < DRIVE_SECONDS:
            send({"T": 1, "L": FORWARD_SPEED, "R": FORWARD_SPEED})
            time.sleep(0.1)  # resend regularly; the firmware may stop if commands stop arriving
    finally:
        stop()  # always stop, even if something goes wrong

    send({"T": 3, "lineNum": 0, "Text": "SCOUT online"})
    print("\n3) Stopped. The OLED should read 'SCOUT online'.")


if __name__ == "__main__":
    main()
