import unittest
from types import SimpleNamespace
from unittest.mock import patch

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from ugv01.scripts.path_plot import DRIVE_SPEED, TURN_SPEED, PathPlot
from ugv01.scripts.ugv_http import HOTSPOT_IP, robot_address


class DiagnosticTests(unittest.TestCase):
    def test_robot_address_precedence(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(robot_address([]), HOTSPOT_IP)
        with patch.dict("os.environ", {"UGV01_IP": "saved-host"}):
            self.assertEqual(robot_address([]), "saved-host")
            self.assertEqual(robot_address(["bench-host"]), "bench-host")

    def test_plot_keys_and_emergency_release(self):
        plot = PathPlot("bench")
        self.addCleanup(plt.close, plot.fig)
        plot.on_press(SimpleNamespace(key="left"))
        self.assertEqual(plot.drive_command(), (-TURN_SPEED, TURN_SPEED))
        plot.on_press(SimpleNamespace(key="up"))
        self.assertEqual(plot.drive_command(), (DRIVE_SPEED, DRIVE_SPEED))
        plot.on_release(SimpleNamespace(key="up"))
        self.assertEqual(plot.drive_command(), (-TURN_SPEED, TURN_SPEED))
        with patch.object(plot, "set_tracks") as stop:
            plot.on_press(SimpleNamespace(key=" "))
            stop.assert_called_once_with(0, 0)
        self.assertEqual(plot.drive_command(), (0, 0))

    def test_odometry_uses_elapsed_time_and_csv_rows_keep_wall_time(self):
        plot = PathPlot("bench")
        self.addCleanup(plt.close, plot.fig)
        reading = {"T": 1001, "y": 45, "L": 0.2, "R": 0.2, "v": 11.6}
        plot.record(reading, now=10, timestamp=2000)
        plot.record(reading, now=11, timestamp=1990)
        self.assertEqual(plot.rows[-1], (1990, 0.2, 0.0, 0.0, 0.2, 0.2, 11.6))
        plot.reset_path()
        self.assertEqual(plot.xs, [0.0])
        self.assertEqual(len(plot.rows), 2)
