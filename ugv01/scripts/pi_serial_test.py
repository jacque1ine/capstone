"""Read ESP32 feedback and run a one-second drive check over the Pi GPIO UART.

Raise the tracks off the ground for the first run. In raspi-config, enable
the serial hardware and disable the login shell over serial, then reboot.
Install pyserial and run python3 ugv01/scripts/pi_serial_test.py.
"""

import json
import time
import serial

# Pi 5 uses /dev/ttyAMA0 for the GPIO UART; Pi 4 and earlier use /dev/serial0.
def serial_port():
    try:
        with open("/proc/cpuinfo") as f:
            if "Raspberry Pi 5" in f.read():
                return "/dev/ttyAMA0"
    except OSError:
        pass
    return "/dev/serial0"


BAUD = 115200
FORWARD_SPEED = 0.15   # m/s per track; keep it slow while testing
DRIVE_SECONDS = 1.0


def send(ser, cmd):
    """Send one JSON command to the ESP32 (newline-terminated)."""
    ser.write((json.dumps(cmd) + "\n").encode("utf-8"))


def read_feedback(ser, timeout=2.0):
    """Return the next T=1001 feedback message as a dict, or None on timeout."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        line = ser.readline()
        if not line:
            continue
        try:
            msg = json.loads(line.decode("utf-8", errors="ignore"))
        except json.JSONDecodeError:
            continue  # partial or non-JSON line; skip it
        if msg.get("T") == 1001:
            return msg
    return None


def stop(ser):
    send(ser, {"T": 1, "L": 0, "R": 0})


def main():
    port = serial_port()
    print(f"Opening {port} at {BAUD} baud...")
    with serial.Serial(port, BAUD, timeout=0.5) as ser:
        ser.reset_input_buffer()

        print("\n1) Feedback while stopped (check which fields exist):")
        fb = read_feedback(ser)
        print(fb if fb else "No feedback received. Check wiring, serial settings, and robot power.")

        print(f"\n2) Driving forward at {FORWARD_SPEED} m/s for {DRIVE_SECONDS} s...")
        try:
            start = time.monotonic()
            while time.monotonic() - start < DRIVE_SECONDS:
                send(ser, {"T": 1, "L": FORWARD_SPEED, "R": FORWARD_SPEED})
                time.sleep(0.1)  # resend regularly; the firmware may stop if commands stop arriving
        finally:
            stop(ser)

        print("\n3) Feedback after stopping:")
        print(read_feedback(ser))

        send(ser, {"T": 3, "lineNum": 0, "Text": "SCOUT online"})
        print("\nDone. The OLED should read 'SCOUT online'.")


if __name__ == "__main__":
    main()
