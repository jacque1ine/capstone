"""Range tracking and vital-sign estimates from sparse IQ frames."""

from __future__ import annotations

import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

from xm125 import WAVELENGTH_M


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
