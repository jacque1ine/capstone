"""
Checks whether the robot's compass (IMU heading) changes when the robot turns.

Run:  python3 ugv01/scripts/heading_check.py
Then turn the robot about a quarter turn by hand, on the floor. Press Ctrl+C to stop.
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ip = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("UGV01_IP", "192.168.4.1")
query = urllib.parse.quote(json.dumps({"T": 130}))
start = None
print("Now turn the robot a quarter turn by hand. Ctrl+C to stop.\n")
try:
    while True:
        fb = json.loads(urllib.request.urlopen(f"http://{ip}/js?json={query}", timeout=1).read())
        if start is None:
            start = fb["y"]
        turned = (fb["y"] - start + 180) % 360 - 180
        print(f"turned {turned:+6.1f} degrees since start")
        time.sleep(0.3)
except KeyboardInterrupt:
    print("\nA quarter turn should read about +90 or -90.")
