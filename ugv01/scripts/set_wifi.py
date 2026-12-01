"""
Make the UGV01 join your own Wi-Fi network (and keep its "UGV" hotspot as a backup).

Run this while your laptop is connected to the robot's "UGV" hotspot:
    python3 set_wifi.py "YourNetworkName" "YourPassword"

Then restart the robot. Its OLED screen will show its new IP address on your network.
Connect your laptop back to your normal Wi-Fi and use that IP, e.g.:
    python3 wifi_test.py 192.168.1.57

Notes:
  - The robot's ESP32 only supports 2.4 GHz Wi-Fi. On an iPhone hotspot, turn on
    "Maximize Compatibility" so it broadcasts on 2.4 GHz.
  - University networks like Eduroam won't work (they need a login the robot can't do).
"""

import json
import sys
import urllib.parse
import urllib.request

ROBOT_IP = "192.168.4.1"  # the robot's address on its own "UGV" hotspot


def send(cmd):
    query = urllib.parse.quote(json.dumps(cmd))
    url = f"http://{ROBOT_IP}/js?json={query}"
    with urllib.request.urlopen(url, timeout=5) as resp:
        return resp.read().decode("utf-8", errors="ignore").strip()


def main():
    if len(sys.argv) != 3:
        print('Usage: python3 set_wifi.py "YourNetworkName" "YourPassword"')
        return
    ssid, password = sys.argv[1], sys.argv[2]

    # 1. Keep the UGV hotspot AND join your network (AP+STA mode).
    print(send({
        "T": 404,
        "ap_ssid": "UGV", "ap_password": "12345678",
        "sta_ssid": ssid, "sta_password": password,
    }))
    # 2. Start in AP+STA mode every time the robot boots.
    print(send({"T": 401, "cmd": 3}))
    # 3. Save the current Wi-Fi settings so they survive a restart.
    print(send({"T": 406}))

    print("\nSaved. Restart the robot; its OLED will show its IP on your network.")


if __name__ == "__main__":
    main()
