"""XM125 sensor geometry, frame acquisition and hardware-free simulation."""

from __future__ import annotations

import os
import sys
import time
import warnings

import numpy as np

WAVELENGTH_M = 4.96e-3  # 60.5 GHz
FWHM_M = {3: 0.14, 4: 0.19}  # radar pulse width per profile
FOV_HALF_ANGLE_DEG = 30.0  # approximate half-power beam of the bare A121


def configure_serial_link() -> None:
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


def simulated_frames(point_m, fs, sweeps, realtime=True, fwhm_m=0.14):
    """Two people: one from the start at 0.9 m, a second who appears at 1.9 m after 8 s."""
    rng = np.random.default_rng(1)
    people = [  # distance, breaths/min, breath mm, pulse/min, pulse mm, amplitude, appears at
        (0.90, 15.0, 3.0, 72.0, 0.30, 1.0, 0.0),
        (1.90, 21.0, 2.5, 90.0, 0.25, 0.5, 8.0),
    ]
    sigma = fwhm_m / 2.355
    static = (2.0 * np.exp(-0.5 * ((point_m - 1.4) / sigma) ** 2) * np.exp(1j * 0.7)      # a chair
              + 1.0 * np.exp(-0.5 * ((point_m - 4.6) / sigma) ** 2) * np.exp(1j * 2.1))   # a wall
    n = 0
    t0 = time.time()
    while True:
        t = n / fs
        clean = static.copy()
        for r0, br, bmm, hr, hmm, amp, t_on in people:
            if t < t_on:
                continue
            r = (r0 + bmm * 1e-3 * np.sin(2 * np.pi * br / 60 * t)
                 + hmm * 1e-3 * np.sin(2 * np.pi * hr / 60 * t))
            clean = clean + amp * np.exp(-0.5 * ((point_m - r) / sigma) ** 2) * np.exp(
                1j * 4 * np.pi * r / WAVELENGTH_M)
        noise = 0.02 * (rng.normal(size=(sweeps, len(point_m)))
                        + 1j * rng.normal(size=(sweeps, len(point_m))))
        yield clean[None, :] + noise
        n += 1
        if realtime:
            time.sleep(max(0.0, t0 + n / fs - time.time()))


def open_sensor(args):
    """Returns (point_m, fs, sweeps, frame_iterator, close_fn)."""
    fs = 20.0
    start_point = int(args.start / 0.0025)
    # 115200 baud carries about 11 kB/s and each point costs 4 bytes per sweep, so the
    # number of points is capped. Short ranges get fine 6 cm steps; long ranges switch
    # to 12 cm steps and a longer, more energetic pulse (profile 4).
    max_points = int(8500 / (args.sweeps * fs * 4))
    for step_length, profile_no in ((24, 3), (48, 4)):
        num_points = int(np.ceil((args.end - args.start) / (step_length * 0.0025))) + 1
        if num_points <= max_points:
            break
    else:
        far = args.start + (max_points - 1) * 48 * 0.0025
        sys.exit(f"--end {args.end} m is too far for the 115200 baud link; "
                 f"the most it can carry is about {far:.1f} m.")
    args.fwhm_m = FWHM_M[profile_no]

    if args.simulate:
        point_m = (start_point + np.arange(num_points) * step_length) * 0.0025
        return point_m, fs, args.sweeps, simulated_frames(
            point_m, fs, args.sweeps, realtime=not args.fast, fwhm_m=args.fwhm_m), lambda: None

    from acconeer.exptool import a121

    far_mode = profile_no == 4
    config = a121.SensorConfig(
        profile=a121.Profile(profile_no), start_point=start_point, num_points=num_points,
        step_length=step_length, sweeps_per_frame=args.sweeps, frame_rate=fs,
        hwaas=128 if far_mode else 64,   # more averaging to pull weak far echoes out of noise
        # the pulse rate sets the farthest distance the chip can measure (5.1 m vs 7.0 m)
        prf=a121.PRF.PRF_13_0_MHz if args.end > 5.0 else a121.PRF.PRF_15_6_MHz,
    )
    configure_serial_link()

    link = {"client": None, "reconnects": 0}

    def connect():
        client = a121.Client.open(serial_port=args.port, override_baudrate=115200)
        metadata = client.setup_session(a121.SessionConfig({1: config}))
        client.start_session()
        link["client"] = client
        return metadata

    def disconnect():
        client, link["client"] = link["client"], None
        if client is not None:
            for fn in (client.stop_session, client.close):
                try:
                    fn()
                except Exception:
                    pass

    metadata = connect()
    point_m = (start_point + np.arange(num_points) * step_length) * metadata.base_step_length_m
    fault_after = int(os.environ.get("XM125_TEST_FAULT", "0"))  # test hook: fake a bad frame

    def frames():
        # The board's USB chip has no flow control, so now and then a byte is lost and
        # the stream goes out of sync. Recover by reopening the link (the serial break
        # on connect resets the board) instead of giving up.
        failures = 0
        n = 0
        while True:
            try:
                n += 1
                if fault_after and n == fault_after:
                    raise RuntimeError("test fault")
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    frame = link["client"].get_next().frame
                failures = 0
                yield frame
            except Exception as e:
                failures += 1
                link["reconnects"] += 1
                print(f"sensor link glitch ({e!r:.80}); reconnecting "
                      f"(#{link['reconnects']})", flush=True)
                if failures > 5:
                    raise
                disconnect()
                time.sleep(0.5)
                try:
                    connect()
                    yield None  # tells the tracker that frames were missed
                except Exception as e2:
                    print(f"reconnect failed: {e2!r:.80}", flush=True)
                    time.sleep(1.0)

    return point_m, fs, args.sweeps, frames(), disconnect
