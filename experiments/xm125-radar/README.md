# XM125 radar experiment

A test of what one SparkFun XM125 (Acconeer A121, 60 GHz pulsed radar) can sense:
people, their distance, breathing, a rough pulse estimate, and fixed structures.
The detection is an experiment. The app reads it through `radard.py`, with no
radar screen: on Drive it adds a distance to the thermal camera's "who is in view"
reading, or finds someone the camera cannot see, while the robot is still. See
`docs/open-questions.md` for what it does and does not promise.

## What it does

- `radar_map.py` — live top-down map. People are coloured bands, walls and objects are
  grey bands, with a card per person for distance, breathing and pulse.
- `radard.py` — the same detection with no window, serving one JSON reading over HTTP.
  This is what runs on the Raspberry Pi and what the SCOUT app reads.
- `vitals.py` — terminal-only version for one person, using Acconeer's breathing
  algorithm.
- `xm125.py` opens the serial connection or generates simulation frames.
  `tracking.py` processes those frames for both the map and the HTTP server.

## Limits found so far

- One antenna: it measures distance, not direction, so everything is drawn as an arc.
  A real 2D map needs the sensor to sweep (servo, or the robot turning).
- Tested mostly in simulation. On the real sensor, distance and presence work;
  breathing and pulse have not been validated against a reference.
- Vitals need the person still for 10-20 s and the sensor not vibrating.

## Setup

1. Flash Acconeer's exploration server onto the XM125 (free Acconeer developer account).
   Hold BOOT, tap RESET, release BOOT, then:
   `python -m acconeer.exptool.flash flash XM125 -p <port> --fetch`, then tap RESET.
2. `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`
   (Python 3.10+. If `cbor2` fails to build, add `--only-binary cbor2`.)

## Run

```
.venv/bin/python radar_map.py --port /dev/cu.usbserial-XX   # real sensor, 0.3-6 m
.venv/bin/python radar_map.py --simulate                    # no hardware
.venv/bin/python radar_map.py --end 3.4                     # finer 6 cm steps
.venv/bin/python radar_map.py --details                     # adds the signal plot
```

## Board quirks (SparkFun breakout, CH340 USB chip)

- It only replies with serial DTR off and RTS on; the scripts open the port that way.
- It drops bytes above 115200 baud, which caps how much range data fits per frame.
- A byte is still lost now and then; `radar_map.py` reconnects by itself.

## On the Raspberry Pi (feeds the app)

The radar plugs into the same Pi as the thermal camera. Copy this folder to
`~/xm125-radar` on the Pi, then:

```
cd ~/xm125-radar
python3 -m venv .venv && .venv/bin/pip install acconeer-exptool scipy   # no [app]: no window needed
.venv/bin/python radard.py --port /dev/ttyUSB0     # check: curl localhost:8001/api/radar
```

The robot's ESP is also a USB serial device, so the radar may be `/dev/ttyUSB1`.
`ls -l /dev/serial/by-id/` shows which is which: the radar is the `1a86` (CH340) one.

To keep it running and reachable from the app:

```
sudo cp radard.service /etc/systemd/system/ && sudo systemctl enable --now radard
sudo tailscale funnel --bg --set-path /radar http://127.0.0.1:8001
```

The app then reads `https://<pi>.ts.net/radar/api/radar` (`RADAR_FEED_URL` in
`app/frontend/src/config/placeholders.ts`). `--simulate` serves two made-up people
and the app labels them as made up.
