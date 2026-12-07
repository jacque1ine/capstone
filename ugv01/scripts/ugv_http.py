"""HTTP transport for UGV01 bench diagnostics."""

import json
import os
from urllib.parse import quote
from urllib.request import urlopen

HOTSPOT_IP = "192.168.4.1"


def robot_address(args):
    return args[0] if args else os.environ.get("UGV01_IP", HOTSPOT_IP)


def send_command(host, command, *, timeout):
    query = quote(json.dumps(command))
    with urlopen(f"http://{host}/js?json={query}", timeout=timeout) as response:
        return response.read().decode("utf-8", errors="ignore").strip()
