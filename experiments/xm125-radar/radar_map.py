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

from tracking import Tracker
from xm125 import FOV_HALF_ANGLE_DEG, open_sensor

COLORS = [(255, 120, 60), (70, 170, 255), (120, 220, 120), (230, 120, 230)]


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
