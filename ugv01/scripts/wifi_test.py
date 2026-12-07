"""Read feedback, drive for one second and stop. First runs require the tracks off the ground.

Run python3 ugv01/scripts/wifi_test.py [robot-ip] on the robot's Wi-Fi.
"""

import sys
import time

if __package__:
    from .ugv_http import robot_address, send_command
else:
    from ugv_http import robot_address, send_command

ROBOT_IP = robot_address(sys.argv[1:])
FORWARD_SPEED = 0.15   # m/s per track; keep it slow while testing
DRIVE_SECONDS = 1.0


def send(cmd, timeout=2.0):
    return send_command(ROBOT_IP, cmd, timeout=timeout)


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
        start = time.monotonic()
        while time.monotonic() - start < DRIVE_SECONDS:
            send({"T": 1, "L": FORWARD_SPEED, "R": FORWARD_SPEED})
            time.sleep(0.1)  # resend regularly; the firmware may stop if commands stop arriving
    finally:
        stop()

    send({"T": 3, "lineNum": 0, "Text": "SCOUT online"})
    print("\n3) Stopped. The OLED should read 'SCOUT online'.")


if __name__ == "__main__":
    main()
