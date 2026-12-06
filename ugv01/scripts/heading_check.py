"""Read the change in IMU heading while turning the robot by hand."""

import json
import sys
import time

if __package__:
    from .ugv_http import robot_address, send_command
else:
    from ugv_http import robot_address, send_command


def main():
    host = robot_address(sys.argv[1:])
    start = None
    print("Now turn the robot a quarter turn by hand. Ctrl+C to stop.\n")
    try:
        while True:
            feedback = json.loads(send_command(host, {"T": 130}, timeout=1))
            if start is None:
                start = feedback["y"]
            turned = (feedback["y"] - start + 180) % 360 - 180
            print(f"turned {turned:+6.1f} degrees since start")
            time.sleep(0.3)
    except KeyboardInterrupt:
        print("\nA quarter turn should read about +90 or -90.")


if __name__ == "__main__":
    main()
