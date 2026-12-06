#!/usr/bin/env python3
"""Find a person in front of the XM125 and read their breathing (and, experimentally, pulse).

The XM125 must be running Acconeer's "exploration server" firmware (see README.md).

    .venv/bin/python vitals.py                       # real sensor on /dev/cu.usbserial-10
    .venv/bin/python vitals.py --mock                # no hardware, checks the pipeline runs
    .venv/bin/python vitals.py --end 2.5 --csv log.csv

Position is RANGE ONLY: the A121 has one antenna, so it reports how far away the
person is, not their direction.
"""

from __future__ import annotations

import argparse
import csv
import time

import numpy as np
from scipy.signal import butter, sosfiltfilt

from acconeer.exptool import a121
from acconeer.exptool.a121.algo.breathing import AppState, Processor, ProcessorConfig, RefAppConfig
from acconeer.exptool.a121.algo.breathing._ref_app import get_sensor_config

def _patch_serial_link_for_sparkfun() -> None:
    """The SparkFun XM125 breakout only responds with DTR deasserted and RTS asserted
    (measured: every other combination is silent). Exptool opens the port with DTR on,
    so open it ourselves with the right line states and no RTS/CTS handshaking."""
    import serial
    from acconeer.exptool._core.communication.links.serial_link import ExploreSerialLink

    def connect(self) -> None:
        self._ser = serial.Serial(
            timeout=self._SERIAL_PACKET_TIMEOUT,
            write_timeout=self._SERIAL_WRITE_TIMEOUT,
            exclusive=True,
        )
        self._ser.baudrate = self._baudrate
        self._ser.port = self._port
        self._ser.rtscts = False
        self._ser.dtr = False
        self._ser.rts = True
        self._ser.open()
        self._buf = bytearray()
        # A break makes the server stop any session and drop back to 115200 baud,
        # which recovers the board after a run that crashed mid-stream.
        self.send_break()

    ExploreSerialLink.connect = connect


STATE_TEXT = {
    AppState.INIT_STATE: "starting",
    AppState.NO_PRESENCE_DETECTED: "nobody detected",
    AppState.INTRA_PRESENCE_DETECTED: "person moving (hold still for vitals)",
    AppState.DETERMINE_DISTANCE_ESTIMATE: "person still, locking distance",
    AppState.ESTIMATE_BREATHING_RATE: "measuring",
}


class HeartRateEstimator:
    """Experimental pulse estimate from chest-surface phase at the person's range bin.

    The heartbeat moves the chest ~0.1-0.5 mm versus several mm for breathing, so this
    only works on a still person close to the sensor, and the number should be treated
    as a guess unless `quality` is high.
    """

    BAND_BPM = (48.0, 150.0)

    def __init__(self, frame_rate: float, window_s: float = 15.0):
        self.fs = frame_rate
        self.n = int(window_s * frame_rate)
        self.buf: list[complex] = []
        lo, hi = (b / 60.0 for b in self.BAND_BPM)
        self.sos = butter(4, [lo, hi], btype="bandpass", fs=frame_rate, output="sos")

    def reset(self) -> None:
        self.buf.clear()

    def update(self, iq_at_person: complex) -> tuple[float, float] | None:
        """Feed one frame's IQ sample. Returns (bpm, quality) once the window is full."""
        self.buf.append(iq_at_person)
        if len(self.buf) > self.n:
            self.buf.pop(0)
        if len(self.buf) < self.n:
            return None
        return self.estimate(np.array(self.buf), self.fs, self.sos, self.BAND_BPM)

    @staticmethod
    def estimate(z, fs, sos, band_bpm) -> tuple[float, float]:
        phase = np.unwrap(np.angle(z))
        # Differentiating suppresses the (much larger, slower) breathing motion and
        # its harmonics relative to the heartbeat.
        x = sosfiltfilt(sos, np.diff(phase))
        nfft = 1 << (int(np.log2(len(x))) + 3)
        spec = np.abs(np.fft.rfft(x * np.hanning(len(x)), n=nfft))
        bpm = np.fft.rfftfreq(nfft, 1 / fs) * 60.0
        in_band = (bpm >= band_bpm[0]) & (bpm <= band_bpm[1])
        peak = int(np.argmax(np.where(in_band, spec, 0)))
        quality = float(spec[peak] / (np.median(spec[in_band]) + 1e-12))
        return float(bpm[peak]), quality


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", default="/dev/cu.usbserial-10")
    ap.add_argument("--mock", action="store_true", help="run without hardware")
    ap.add_argument("--start", type=float, default=0.3, help="nearest distance to watch (m)")
    ap.add_argument("--end", type=float, default=1.5, help="farthest distance to watch (m)")
    ap.add_argument("--baudrate", type=int, default=115200,
                    help="serial baud rate (the SparkFun board's CH340 drops bytes above 115200)")
    ap.add_argument("--sweeps", type=int, default=4,
                    help="sweeps per frame; 4 keeps the stream within 115200 baud")
    ap.add_argument("--stock-serial", action="store_true",
                    help="use exptool's own serial setup instead of the SparkFun DTR/RTS fix")
    ap.add_argument("--hr-quality", type=float, default=6.0,
                    help="minimum peak-to-median ratio before a pulse is shown")
    ap.add_argument("--csv", help="append one row per second to this file")
    args = ap.parse_args()

    # Fewer sweeps per frame than Acconeer's default (16) so the data fits through
    # 115200 baud; more averaging per sweep (hwaas) wins back the signal-to-noise.
    cfg = RefAppConfig(start_m=args.start, end_m=args.end,
                       sweeps_per_frame=args.sweeps, hwaas=64)
    sensor_config = get_sensor_config(cfg)
    fs = sensor_config.frame_rate

    if args.mock:
        client = a121.Client.open(mock=True)
    else:
        if not args.stock_serial:
            _patch_serial_link_for_sparkfun()
        client = a121.Client.open(serial_port=args.port, override_baudrate=args.baudrate)

    metadata = client.setup_session(a121.SessionConfig({1: sensor_config}))
    processor_config = ProcessorConfig()
    processor_config.num_distances_to_analyze = cfg.num_distances_to_analyze
    processor_config.distance_determination_duration = cfg.distance_determination_duration
    processor_config.use_presence_processor = cfg.use_presence_processor
    processor_config.breathing_config = cfg.breathing_config
    processor_config.presence_config = cfg.presence_config
    processor = Processor(
        sensor_config=sensor_config, processor_config=processor_config, metadata=metadata
    )
    point_m = (
        sensor_config.start_point + np.arange(sensor_config.num_points) * sensor_config.step_length
    ) * metadata.base_step_length_m

    hr = HeartRateEstimator(fs)
    writer = None
    if args.csv:
        f = open(args.csv, "a", newline="")
        writer = csv.writer(f)
        if f.tell() == 0:
            writer.writerow(["unix_time", "state", "distance_m", "breathing_bpm",
                             "heart_bpm", "heart_quality"])

    print(f"Watching {point_m[0]:.2f}-{point_m[-1]:.2f} m at {fs:.0f} frames/s. Ctrl-C to stop.")
    client.start_session()
    last_print = 0.0
    breathing_bpm = None
    try:
        while True:
            result = client.get_next()
            out = processor.process(result)
            pres = out.presence_result

            distance = None
            heart = None
            if out.app_state == AppState.ESTIMATE_BREATHING_RATE:
                lo, hi = out.distances_being_analyzed
                sweep = result.frame[:, lo:hi].mean(axis=0)
                best = int(np.argmax(np.abs(sweep)))
                distance = float(point_m[lo + best])
                heart = hr.update(complex(sweep[best]))
                if out.breathing_result and out.breathing_result.breathing_rate is not None:
                    breathing_bpm = out.breathing_result.breathing_rate
            else:
                hr.reset()
                breathing_bpm = None
                if pres.presence_detected:
                    distance = float(pres.presence_distance)

            now = time.time()
            if now - last_print < 1.0:
                continue
            last_print = now

            heart_ok = heart is not None and heart[1] >= args.hr_quality
            parts = [f"{STATE_TEXT[out.app_state]:<38}"]
            parts.append(f"dist {distance:4.2f} m" if distance is not None else "dist  --   ")
            parts.append(f"breath {breathing_bpm:4.1f}/min" if breathing_bpm else "breath  -- ")
            if heart is None:
                parts.append("pulse  --")
            else:
                tag = "" if heart_ok else " (low confidence)"
                parts.append(f"pulse~ {heart[0]:3.0f}/min q={heart[1]:.1f}{tag}")
            print("  ".join(parts), flush=True)

            if writer:
                writer.writerow([
                    f"{now:.1f}", out.app_state.name,
                    "" if distance is None else f"{distance:.3f}",
                    "" if not breathing_bpm else f"{breathing_bpm:.1f}",
                    "" if heart is None else f"{heart[0]:.0f}",
                    "" if heart is None else f"{heart[1]:.2f}",
                ])
                f.flush()
    except KeyboardInterrupt:
        pass
    finally:
        # Ctrl-C can land mid-message; the next run's serial break resets the board anyway.
        for shutdown in (client.stop_session, client.close):
            try:
                shutdown()
            except Exception:
                pass


if __name__ == "__main__":
    main()
