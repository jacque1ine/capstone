#!/usr/bin/env python3
"""Live top-down map of people in front of the XM125, with breathing and pulse per person.

    .venv/bin/python radar_map.py                 # real sensor
    .venv/bin/python radar_map.py --simulate      # two fake people, no hardware
    .venv/bin/python radar_map.py --end 3.5       # watch farther out

IMPORTANT: one XM125 has a single antenna, so it measures how FAR each person is but
not in which DIRECTION. Each person is therefore drawn as an arc across the sensor's
field of view (everywhere they could be at that distance), not as a dot.
Two people are told apart only if their distances differ by roughly 25 cm or more.
"""

from __future__ import annotations

import argparse
import queue
import sys
import threading
import time

import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

WAVELENGTH_M = 4.96e-3  # 60.5 GHz
FWHM_M = {3: 0.14, 4: 0.19}  # radar pulse width per profile
FOV_HALF_ANGLE_DEG = 30.0  # approximate half-power beam of the bare A121
COLORS = [(255, 120, 60), (70, 170, 255), (120, 220, 120), (230, 120, 230)]


# ----------------------------------------------------------------------------- processing


class Track:
    def __init__(self, tid: int, dist: float, t: float, vbin: int):
        self.id = tid
        self.dist = dist
        self.born = t
        self.last_seen = t
        self.vbin = vbin          # range bin used for vitals (changes only on real movement)
        self.still_since = t
        self.snr_db = 0.0
        self.hits = 1             # updates in which this track was detected
        self.breath: tuple[float, float] | None = None   # (per-minute, quality)
        self.pulse: tuple[float, float] | None = None
        self.wave_mm: np.ndarray | None = None


class Tracker:
    """Turns a stream of sparse-IQ frames into tracked people with vital signs.

    Detection: slow-time variance per range bin compared with the thermal noise
    measured from sweep-to-sweep differences inside each frame. Anything alive moves
    (even breathing is millimetres, i.e. a full phase turn at 60 GHz); walls don't.
    """

    def __init__(self, point_m: np.ndarray, fs: float, sweeps: int, *,
                 threshold_db: float = 10.0, detect_s: float = 3.0, vitals_s: float = 20.0,
                 max_tracks: int = 4, fwhm_m: float = 0.14):
        self.fwhm_m = fwhm_m
        self.static_db = np.zeros(len(point_m))
        self.surfaces: list[float] = []
        self.point_m = point_m
        self.step_m = float(point_m[1] - point_m[0])
        self.fs = fs
        self.sweeps = sweeps
        self.threshold_db = threshold_db
        self.n_detect = int(detect_s * fs)
        self.n_vitals = int(vitals_s * fs)
        self.max_tracks = max_tracks
        self.static_threshold_db = 15.0
        self.buf = np.zeros((self.n_vitals, len(point_m)), dtype=complex)
        self.count = 0
        self.noise = None  # per-bin single-sweep noise power (EMA)
        self.tracks: list[Track] = []
        self.next_id = 1
        self.snr_db = np.zeros(len(point_m))
        self.sos_breath = butter(2, [0.1, 0.7], btype="bandpass", fs=fs, output="sos")
        self.sos_pulse = butter(4, [0.8, 2.5], btype="bandpass", fs=fs, output="sos")

    @property
    def t(self) -> float:
        return self.count / self.fs

    def add_frame(self, frame: np.ndarray) -> None:
        """frame: (sweeps, points) complex."""
        if frame.shape[0] >= 2:
            d = np.diff(frame, axis=0)
            n = np.mean(np.abs(d) ** 2, axis=0) / 2.0
            self.noise = n if self.noise is None else 0.98 * self.noise + 0.02 * n
        self.buf = np.roll(self.buf, -1, axis=0)
        self.buf[-1] = frame.mean(axis=0)
        self.count += 1

    def gap(self) -> None:
        """Frames were lost: vitals windows must not span the hole, so restart them."""
        for tr in self.tracks:
            tr.still_since = self.t
            tr.last_seen = self.t
            tr.breath = tr.pulse = tr.wave_mm = None

    # -- detection and tracking

    def update(self) -> list[Track]:
        if self.count < self.n_detect or self.noise is None:
            return []
        recent = self.buf[-self.n_detect:]
        motion = np.mean(np.abs(recent - recent.mean(axis=0)) ** 2, axis=0)
        noise = np.maximum(self.noise / self.sweeps, 1e-12)
        self.snr_db = 10 * np.log10(np.maximum(motion / noise, 1e-6))

        min_sep = max(1, int(round(1.7 * self.fwhm_m / self.step_m)))

        # Things that reflect but do not move: walls, furniture, and so on.
        steady = self.buf[-min(self.count, self.n_vitals):].mean(axis=0)
        self.static_db = 10 * np.log10(np.maximum(np.abs(steady) ** 2 / noise, 1e-6))
        sp, _ = find_peaks(np.concatenate(([-99.0], self.static_db, [-99.0])),
                           height=self.static_threshold_db, distance=min_sep, prominence=6.0)
        sp = sorted(sp - 1, key=lambda p: -self.static_db[p])[:5]
        self.surfaces = sorted(float(self.point_m[p]) for p in sp)
        peaks, _ = find_peaks(
            np.concatenate(([-99.0], self.snr_db, [-99.0])),
            height=self.threshold_db, distance=min_sep, prominence=6.0,
        )
        peaks = peaks - 1
        peaks = sorted(peaks, key=lambda p: -self.snr_db[p])[: self.max_tracks]
        detections = [(self._refine(p), float(self.snr_db[p])) for p in peaks]

        now = self.t
        unused = list(self.tracks)
        for dist, snr in detections:
            best = min(unused, key=lambda tr: abs(tr.dist - dist), default=None)
            if best is not None and abs(best.dist - dist) < 0.35:
                unused.remove(best)
                best.dist += 0.3 * (dist - best.dist)
                best.last_seen = now
                best.hits += 1
                best.snr_db = snr
            elif len(self.tracks) < self.max_tracks:
                tr = Track(self.next_id, dist, now, self._bin(dist))
                tr.snr_db = snr
                self.next_id += 1
                self.tracks.append(tr)
        self.tracks = [tr for tr in self.tracks if now - tr.last_seen < 3.0]

        for tr in self.tracks:
            if abs(tr.dist - self.point_m[tr.vbin]) > self.step_m:
                tr.vbin = self._bin(tr.dist)
                tr.still_since = now
                tr.breath = tr.pulse = tr.wave_mm = None
            self._vitals(tr, now)
        # Only report tracks detected repeatedly and recently, to hide flickers and echoes
        # that cross the threshold for a moment.
        return sorted((tr for tr in self.tracks if tr.hits >= 5 and now - tr.last_seen < 1.5),
                      key=lambda tr: tr.dist)

    def _bin(self, dist: float) -> int:
        return int(np.argmin(np.abs(self.point_m - dist)))

    def _refine(self, p: int) -> float:
        """Parabolic interpolation of the peak position."""
        if 0 < p < len(self.snr_db) - 1:
            a, b, c = self.snr_db[p - 1: p + 2]
            denom = a - 2 * b + c
            off = 0.5 * (a - c) / denom if abs(denom) > 1e-9 else 0.0
            return float(self.point_m[p] + np.clip(off, -0.5, 0.5) * self.step_m)
        return float(self.point_m[p])

    # -- vital signs

    def _vitals(self, tr: Track, now: float) -> None:
        still_s = min(now - tr.still_since, self.n_vitals / self.fs, self.count / self.fs)
        n = int(still_s * self.fs)
        if n < int(10 * self.fs):
            tr.breath = tr.pulse = None
            return
        lo, hi = max(0, tr.vbin - 1), min(len(self.point_m), tr.vbin + 2)
        seg = self.buf[-n:, lo:hi]
        z = seg[:, int(np.argmax(np.mean(np.abs(seg), axis=0)))]
        phase = np.unwrap(np.angle(z))
        phase = phase - np.polyval(np.polyfit(np.arange(n), phase, 1), np.arange(n))

        breath_sig = sosfiltfilt(self.sos_breath, phase)
        tr.wave_mm = breath_sig * WAVELENGTH_M / (4 * np.pi) * 1e3
        tr.breath = self._spectral_peak(breath_sig, (6.0, 40.0))
        if n >= int(15 * self.fs):
            # Differentiate to push down breathing and its harmonics before the pulse band.
            tr.pulse = self._spectral_peak(sosfiltfilt(self.sos_pulse, np.diff(phase)),
                                           (48.0, 150.0))
        else:
            tr.pulse = None

    def _spectral_peak(self, x: np.ndarray, band_bpm: tuple[float, float]) -> tuple[float, float]:
        nfft = 1 << (int(np.log2(len(x))) + 3)
        spec = np.abs(np.fft.rfft(x * np.hanning(len(x)), n=nfft))
        bpm = np.fft.rfftfreq(nfft, 1 / self.fs) * 60.0
        in_band = (bpm >= band_bpm[0]) & (bpm <= band_bpm[1])
        peak = int(np.argmax(np.where(in_band, spec, 0)))
        quality = float(spec[peak] / (np.median(spec[in_band]) + 1e-12))
        return float(bpm[peak]), quality


# ----------------------------------------------------------------------------- frame sources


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
    from vitals import _patch_serial_link_for_sparkfun

    far_mode = profile_no == 4
    config = a121.SensorConfig(
        profile=a121.Profile(profile_no), start_point=start_point, num_points=num_points,
        step_length=step_length, sweeps_per_frame=args.sweeps, frame_rate=fs,
        hwaas=128 if far_mode else 64,   # more averaging to pull weak far echoes out of noise
        # the pulse rate sets the farthest distance the chip can measure (5.1 m vs 7.0 m)
        prf=a121.PRF.PRF_13_0_MHz if args.end > 5.0 else a121.PRF.PRF_15_6_MHz,
    )
    _patch_serial_link_for_sparkfun()
    import os
    import warnings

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

    close = disconnect

    return point_m, fs, args.sweeps, frames(), close


# ----------------------------------------------------------------------------- display


def vital_text(value, quality_min, still_s, need_s, unit):
    """Plain-language reading for one vital sign: (text, is_a_real_number)."""
    if value is None:
        wait = max(0, int(np.ceil(need_s - still_s)))
        return (f"hold still… {wait} s" if wait else "reading…"), False
    if value[1] >= quality_min:
        return f"{value[0]:.0f} {unit}", True
    return "can't read yet", False


def run_gui(args, point_m, fs, sweeps, frames, close):
    import pyqtgraph as pg
    from PySide6 import QtCore, QtWidgets

    tracker = Tracker(point_m, fs, sweeps, threshold_db=args.threshold, fwhm_m=args.fwhm_m)
    q: queue.Queue = queue.Queue()
    stop = threading.Event()
    error: list[BaseException] = []

    def reader():
        try:
            for fr in frames:
                if stop.is_set():
                    break
                q.put(fr)
        except BaseException as e:  # shown in the header
            error.append(e)

    app = QtWidgets.QApplication.instance() or QtWidgets.QApplication(sys.argv)
    pg.setConfigOptions(antialias=True, background=(18, 20, 26), foreground=(200, 205, 215))
    win = QtWidgets.QWidget()
    win.setWindowTitle("Who is in front of the sensor?")
    win.resize(1280, 800)
    win.setStyleSheet("""
        QWidget { background: #12141a; color: #d6dae3; font-size: 15px; }
        QLabel#headline { font-size: 34px; font-weight: 600; color: #ffffff; }
        QLabel#sub { color: #8e97a8; }
        QFrame#card { background: #1c2029; border-radius: 12px; }
        QFrame#card QLabel { background: transparent; }
        QLabel#name { font-size: 20px; font-weight: 600; }
        QLabel#big { font-size: 26px; font-weight: 600; color: #ffffff; }
        QLabel#dim { font-size: 20px; color: #8e97a8; }
        QLabel#cap { color: #8e97a8; font-size: 13px; }
    """)
    root = QtWidgets.QHBoxLayout(win)
    root.setContentsMargins(20, 16, 20, 16)
    root.setSpacing(20)

    r_max = float(point_m[-1])
    half = np.radians(FOV_HALF_ANGLE_DEG)
    ang = np.linspace(-half, half, 60)

    # ---- left: headline + map
    left = QtWidgets.QVBoxLayout()
    root.addLayout(left, 5)
    headline = QtWidgets.QLabel("Starting…")
    headline.setObjectName("headline")
    left.addWidget(headline)
    sub = QtWidgets.QLabel(
        f"The sensor sees a cone in front of it, from {point_m[0]:.1f} to {r_max:.1f} m. "
        "It measures how far away things are, but not whether they are to the left or right, "
        "so everything is drawn as a curved band at its distance.  "
        "Coloured bands = people (they move).  Grey bands = walls and objects (they don't).")
    sub.setObjectName("sub")
    sub.setWordWrap(True)
    left.addWidget(sub)

    mapw = pg.PlotWidget()
    left.addWidget(mapw, 1)
    mp = mapw.getPlotItem()
    mp.setAspectLocked(True)
    mp.hideAxis("bottom")
    mp.hideAxis("left")
    mp.setMouseEnabled(False, False)
    mp.setMenuEnabled(False)
    mp.hideButtons()
    xr = r_max * np.sin(half)
    mp.setXRange(-xr - 0.2 * r_max, xr + 0.45 * r_max, padding=0)
    mp.setYRange(-0.09 * r_max, 1.1 * r_max, padding=0)

    def polygon(x, y, pen, brush):
        item = QtWidgets.QGraphicsPathItem(pg.arrayToQPath(np.asarray(x, float),
                                                           np.asarray(y, float)))
        item.setPen(pg.mkPen(pen))
        item.setBrush(pg.mkBrush(brush))
        mp.addItem(item)

    polygon(np.concatenate(([0], r_max * np.sin(ang), [0])),
            np.concatenate(([0], r_max * np.cos(ang), [0])), (70, 80, 100), (40, 48, 66, 140))
    blind = float(point_m[0])  # closer than this is not measured
    polygon(np.concatenate(([0], blind * np.sin(ang), [0])),
            np.concatenate(([0], blind * np.cos(ang), [0])), None, (18, 20, 26, 255))
    for r in np.arange(1.0 if r_max > 3.5 else 0.5, r_max + 1e-6, 1.0 if r_max > 3.5 else 0.5):
        mp.addItem(pg.PlotCurveItem(r * np.sin(ang), r * np.cos(ang),
                                    pen=pg.mkPen((70, 80, 100), style=QtCore.Qt.DashLine)))
        lab = pg.TextItem(f"{r:.1f} m", color=(120, 130, 150), anchor=(1.1, 0.5))
        lab.setPos(-r * np.sin(half), r * np.cos(half))
        mp.addItem(lab)
    mp.addItem(pg.ScatterPlotItem([0], [0], symbol="t1", size=18, brush=(230, 230, 230)))
    for text, pos, anchor in (("SENSOR", (0, 0), (0.5, -0.5)),
                              ("▲ sensor faces this way", (0, r_max), (0.5, 1.3))):
        t = pg.TextItem(text, color=(200, 205, 215), anchor=anchor)
        t.setPos(*pos)
        mp.addItem(t)

    arcs, badges, badge_text = [], [], []
    for c in COLORS:
        arc = pg.PlotCurveItem(pen=pg.mkPen((*c, 200), width=12, cap=QtCore.Qt.RoundCap))
        badge = pg.ScatterPlotItem(size=34, brush=pg.mkBrush(c), pen=pg.mkPen((18, 20, 26), width=3))
        txt = pg.TextItem("", color=(18, 20, 26), anchor=(0.5, 0.5))
        f = txt.textItem.font()
        f.setBold(True)
        f.setPointSize(15)
        txt.setFont(f)
        for item in (arc, badge, txt):
            mp.addItem(item)
        arcs.append(arc)
        badges.append(badge)
        badge_text.append(txt)

    # ---- fixed structures: one shaded slice of the cone per distance step
    step = float(point_m[1] - point_m[0])
    slices = []
    for r in point_m:
        r0, r1 = max(r - step / 2, 0.0), r + step / 2
        item = QtWidgets.QGraphicsPathItem(pg.arrayToQPath(
            np.concatenate((r1 * np.sin(ang), r0 * np.sin(ang[::-1]), [r1 * np.sin(ang[0])])),
            np.concatenate((r1 * np.cos(ang), r0 * np.cos(ang[::-1]), [r1 * np.cos(ang[0])]))))
        item.setPen(pg.mkPen(None))
        item.setZValue(-1)
        mp.addItem(item)
        slices.append(item)
    surface_labels = []
    for _ in range(5):
        t = pg.TextItem("", color=(175, 182, 196), anchor=(0, 0.5))
        mp.addItem(t)
        surface_labels.append(t)

    # ---- optional technical plot
    prof = None
    if args.details:
        pw = pg.PlotWidget()
        pw.setFixedHeight(190)
        pw.setTitle("Technical: movement strength by distance (dB above noise)")
        pw.setYRange(-5, 60)
        pw.showGrid(y=True, alpha=0.2)
        prof = pw.plot(pen=pg.mkPen((200, 205, 215), width=2))
        pw.addItem(pg.InfiniteLine(args.threshold, angle=0,
                                   pen=pg.mkPen((230, 200, 80), style=QtCore.Qt.DashLine)))
        left.addWidget(pw)

    # ---- right: one card per person
    right = QtWidgets.QVBoxLayout()
    right.setSpacing(12)
    root.addLayout(right, 4)
    cards = []
    for i, c in enumerate(COLORS):
        card = QtWidgets.QFrame()
        card.setObjectName("card")
        grid = QtWidgets.QGridLayout(card)
        grid.setContentsMargins(16, 12, 16, 12)
        grid.setHorizontalSpacing(18)
        name = QtWidgets.QLabel()
        name.setObjectName("name")
        name.setStyleSheet(f"color: rgb{c};")
        status = QtWidgets.QLabel()
        status.setObjectName("cap")
        status.setAlignment(QtCore.Qt.AlignRight | QtCore.Qt.AlignVCenter)
        grid.addWidget(name, 0, 0, 1, 2)
        grid.addWidget(status, 0, 2)
        vals = []
        for col, caption in enumerate(("DISTANCE", "BREATHING", "PULSE (rough estimate)")):
            cap = QtWidgets.QLabel(caption)
            cap.setObjectName("cap")
            val = QtWidgets.QLabel("–")
            grid.addWidget(cap, 1, col)
            grid.addWidget(val, 2, col)
            vals.append(val)
        wave = pg.PlotWidget()
        wave.setFixedHeight(70)
        wave.hideAxis("left")
        wave.hideAxis("bottom")
        wave.setMouseEnabled(False, False)
        wave.setMenuEnabled(False)
        wave.hideButtons()
        wave.setBackground((28, 32, 41))
        curve = wave.plot(pen=pg.mkPen(c, width=2))
        grid.addWidget(wave, 3, 0, 1, 3)
        wcap = QtWidgets.QLabel("chest movement, last 20 seconds")
        wcap.setObjectName("cap")
        grid.addWidget(wcap, 4, 0, 1, 3)
        right.addWidget(card)
        card.hide()
        cards.append((card, name, status, vals, curve))
    nobody = QtWidgets.QLabel(
        "Nobody detected.\n\nStand or sit in front of the sensor, inside the shaded cone. "
        "Breathing appears after about 10 seconds of holding still, pulse after about 15.")
    nobody.setObjectName("sub")
    nobody.setWordWrap(True)
    nobody.setAlignment(QtCore.Qt.AlignTop)
    right.addWidget(nobody)
    right.addStretch(1)

    slot_of: dict[int, int] = {}  # track id -> colour slot, so colours stay with a person
    state = {"last_update": 0.0, "last_print": 0.0, "t_start": time.time()}

    def set_value(label, text, real):
        label.setText(text)
        label.setObjectName("big" if real else "dim")
        label.style().unpolish(label)
        label.style().polish(label)

    def tick():
        if error:
            headline.setText("Sensor not responding")
            sub.setText(f"{error[0]!r}\nCheck the USB cable, press RESET on the board, and restart.")
            return
        got = False
        while True:
            try:
                fr = q.get_nowait()
                if fr is None:
                    tracker.gap()
                    continue
                tracker.add_frame(fr)
                got = True
            except queue.Empty:
                break
            if args.fast and tracker.t - state["last_update"] >= 0.5:
                break
        if got and tracker.t - state["last_update"] >= 0.5:
            state["last_update"] = tracker.t
            redraw(tracker.update())
        if args.screenshot:
            elapsed = tracker.t if args.fast else time.time() - state["t_start"]
            if elapsed >= args.duration:
                win.grab().save(args.screenshot)
                app.quit()

    def redraw(tracks):
        if prof is not None:
            prof.setData(point_m, tracker.snr_db)
        strength = np.clip((tracker.static_db - tracker.static_threshold_db) / 35.0, 0, 1)
        for item, a in zip(slices, strength):
            item.setBrush(pg.mkBrush(205, 212, 226, int(40 + 170 * a) if a > 0 else 0))
        # label fixed things, except where a person is standing (people reflect steadily too)
        fixed = [d for d in tracker.surfaces
                 if all(abs(d - tr.dist) > 0.3 for tr in tracks)]
        for k, t in enumerate(surface_labels):
            if k < len(fixed):
                t.setText(f"wall / object  {fixed[k]:.1f} m")
                t.setPos(fixed[k] * np.sin(half) + 0.08, fixed[k] * np.cos(half))
            else:
                t.setText("")
        live = {tr.id for tr in tracks}
        for tid in [k for k in slot_of if k not in live]:
            del slot_of[tid]
        for tr in tracks:
            if tr.id not in slot_of:
                free = [i for i in range(len(COLORS)) if i not in slot_of.values()]
                if free:
                    slot_of[tr.id] = free[0]
        shown = [tr for tr in tracks if tr.id in slot_of]
        if tracker.t < 4:
            headline.setText("Warming up…")
        elif not shown:
            headline.setText("Nobody in view")
        else:
            headline.setText("1 person in view" if len(shown) == 1 else f"{len(shown)} people in view")
        nobody.setVisible(not shown and tracker.t >= 4)

        used = set()
        lines = []
        for n, tr in enumerate(shown, 1):
            i = slot_of[tr.id]
            used.add(i)
            arcs[i].setData(tr.dist * np.sin(ang), tr.dist * np.cos(ang))
            badges[i].setData([0], [tr.dist])
            badge_text[i].setText(str(n))
            badge_text[i].setPos(0, tr.dist)

            card, name, status, vals, curve = cards[i]
            still_s = tracker.t - tr.still_since
            moving = still_s < 4.0 and tracker.t - tr.born > 4.0
            name.setText(f"●  Person {n}")
            status.setText("moving — vitals need them to hold still" if moving
                           else f"holding still for {still_s:.0f} s")
            set_value(vals[0], f"{tr.dist:.2f} m", True)
            if moving:
                b = p = ("–", False)
            else:
                b = vital_text(tr.breath, args.q_breath, still_s, 10, "breaths/min")
                p = vital_text(tr.pulse, args.q_pulse, still_s, 15, "beats/min")
            set_value(vals[1], *b)
            set_value(vals[2], *p)
            if tr.wave_mm is not None and not moving:
                curve.setData(-np.arange(len(tr.wave_mm))[::-1] / fs, tr.wave_mm)
            else:
                curve.setData([], [])
            card.show()
            # keep cards in nearest-first order
            right.removeWidget(card)
            right.insertWidget(n - 1, card)
            lines.append(f"Person {n} {tr.dist:.2f} m, breathing {b[0]}, pulse {p[0]}")
        for i in range(len(COLORS)):
            if i not in used:
                arcs[i].setData([], [])
                badges[i].setData([], [])
                badge_text[i].setText("")
                cards[i][0].hide()
        if tracker.t - state["last_print"] >= 2.0:
            state["last_print"] = tracker.t
            print(f"[{tracker.t:5.0f}s] " + (" | ".join(lines) if lines else "nobody detected"),
                  flush=True)

    thread = threading.Thread(target=reader, daemon=True)
    thread.start()
    timer = QtCore.QTimer()
    timer.timeout.connect(tick)
    timer.start(0 if args.fast else 100)
    win.show()
    try:
        app.exec()
    finally:
        stop.set()
        thread.join(timeout=2.0)
        close()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", default="/dev/cu.usbserial-10")
    ap.add_argument("--simulate", action="store_true", help="two fake people, no hardware")
    ap.add_argument("--start", type=float, default=0.3, help="nearest distance watched (m)")
    ap.add_argument("--end", type=float, default=6.0,
                    help="farthest distance watched (m); 3.4 or less gives finer 6 cm steps")
    ap.add_argument("--sweeps", type=int, default=2, help="sweeps per frame")
    ap.add_argument("--threshold", type=float, default=10.0,
                    help="movement needed to count as a person, dB above noise")
    ap.add_argument("--q-breath", type=float, default=5.0, help="min quality to show breathing")
    ap.add_argument("--q-pulse", type=float, default=6.0, help="min quality to show pulse")
    ap.add_argument("--details", action="store_true", help="also show the technical signal plot")
    ap.add_argument("--screenshot", help="save the window to this PNG after --duration, then exit")
    ap.add_argument("--duration", type=float, default=30.0)
    ap.add_argument("--fast", action="store_true", help="simulation only: run faster than real time")
    args = ap.parse_args()
    run_gui(args, *open_sensor(args))


if __name__ == "__main__":
    main()
