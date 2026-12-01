# XM125 radar experiment

A test of what one SparkFun XM125 (Acconeer A121, 60 GHz pulsed radar) can sense:
people, their distance, breathing, a rough pulse estimate, and fixed structures.
This is an experiment, not part of the SCOUT app or the robot stack.

## What it does

- `radar_map.py` — live top-down map. People are coloured bands, walls and objects are
  grey bands, with a card per person for distance, breathing and pulse.
- `vitals.py` — terminal-only version for one person, using Acconeer's breathing
  algorithm. Also holds the serial-port fix that `radar_map.py` imports.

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
