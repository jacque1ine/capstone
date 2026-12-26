import unittest
import math
from array import array
from types import SimpleNamespace as NS
from .ros import convert, diagnostics


class Conversion(unittest.TestCase):
    def test_grid(self):
        origin = NS(
            position=NS(x=-2, y=3), orientation=NS(x=0, y=0, z=0.5**0.5, w=0.5**0.5)
        )
        result = convert(
            NS(
                info=NS(origin=origin, width=2, height=1, resolution=0.1),
                header=NS(stamp=NS(sec=3, nanosec=500000000)),
                data=array("b", [-1, 100]),
            ),
            7,
        )
        self.assertEqual(result["timestamp"], 3.5)
        self.assertAlmostEqual(result["origin_rad"], math.pi / 2)
        self.assertEqual(result["cells_base64"], "/2Q=")

    def test_loss(self):
        self.assertFalse(diagnostics(9, 9, 9, 0, 9)["localized"])
        self.assertTrue(diagnostics(9, 0, 9, 9, 0)["stale"])
        self.assertFalse(diagnostics(9, 9, 0, 9, 9)["odometry"])
