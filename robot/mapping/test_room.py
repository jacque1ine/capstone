import math
import unittest
from robot.ros2.src.scout_mapping.room import intersects, ranges


class VirtualLaser(unittest.TestCase):
    def test_scan_order_and_rotation(self):
        scan = ranges(0, 0, 0)
        self.assertEqual(len(scan), 360)
        self.assertEqual(scan[::90], [4, 3, 5, 3])
        self.assertAlmostEqual(ranges(1, 0, 0)[180], 4)
        self.assertAlmostEqual(ranges(1, 0, math.pi / 2)[180], 3)

    def test_occlusion_and_clearance(self):
        self.assertAlmostEqual(ranges(0, 2, 0)[180], 1.5)
        self.assertAlmostEqual(ranges(2, -1.5, 0)[180], 1)
        self.assertFalse(intersects(1.5, 0))
        self.assertTrue(intersects(1.4, 2))
        self.assertTrue(intersects(4.9, 0))
        self.assertTrue(math.isinf(ranges(0, 0, 0, maximum=2)[180]))
