#!/usr/bin/env python3
import math
import json
import time
import urllib.request

import rclpy
from rclpy.node import Node
from geometry_msgs.msg import TransformStamped
from nav_msgs.msg import Odometry
from sensor_msgs.msg import Imu, LaserScan
from rosidl_runtime_py.set_message import set_message_fields
from tf2_ros import TransformBroadcaster


class Telemetry(Node):
    def __init__(self):
        super().__init__("track_feedback")
        self.url = self.declare_parameter(
            "url", "http://127.0.0.1:9090/telemetry"
        ).value
        self.gyro = self.declare_parameter("gyro_scale", 0.0).value
        self.accel = self.declare_parameter("accel_scale", 0.0).value
        ekf = self.declare_parameter("ekf", False).value
        self.tf = None if ekf else TransformBroadcaster(self)
        self.odom = self.create_publisher(Odometry, "/tracks" if ekf else "/odom", 10)
        self.imu = self.create_publisher(Imu, "/imu/data_raw", 10)
        self.scan = None
        if self.declare_parameter("simulation", False).value:
            self.scan = self.create_publisher(LaserScan, "/scan", 10)
            self.scale = self.declare_parameter("odom_scale", 1.0).value
            self.mount = [
                self.declare_parameter("laser_" + axis, 0.0).value
                for axis in ("x", "y", "yaw")
            ]
        self.last = None
        self.create_timer(0.05, self.poll)

    def laser(self, pose, stamp):
        from room import ranges

        x, y, heading = pose
        dx, dy, yaw = self.mount
        c, s = math.cos(heading), math.sin(heading)
        msg = LaserScan()
        msg.header.stamp = stamp
        msg.header.frame_id = "laser"
        msg.angle_min = -math.pi
        msg.angle_increment = math.tau / 360
        msg.angle_max = msg.angle_min + 359 * msg.angle_increment
        msg.range_min = 0.05
        msg.range_max = 10.0
        msg.scan_time = 0.1
        msg.ranges = ranges(x + c * dx - s * dy, y + s * dx + c * dy, heading + yaw)
        self.scan.publish(msg)

    def poll(self):
        try:
            with urllib.request.urlopen(self.url, timeout=0.08) as response:
                data = json.load(response)
        except (OSError, ValueError):
            return
        if (
            not data["fresh"]
            or data["timestamp"] == self.last
            or abs(time.time() - data["timestamp"]) > 0.3
        ):
            return
        self.last = data["timestamp"]
        odom = Odometry()
        set_message_fields(odom, data["odom"])
        odom.twist.covariance[0] = odom.twist.covariance[35] = 0.05
        if self.scan:
            # Synthetic encoder bias affects odometry only, never the ray origin.
            odom.pose.pose.position.x *= self.scale
            odom.pose.pose.position.y *= self.scale
            odom.twist.twist.linear.x *= self.scale
        self.odom.publish(odom)
        if self.tf:
            transform = TransformStamped(header=odom.header, child_frame_id="base_link")
            p = odom.pose.pose
            transform.transform.translation.x = p.position.x
            transform.transform.translation.y = p.position.y
            transform.transform.rotation = p.orientation
            self.tf.sendTransform(transform)
        if self.scan:
            self.laser(data["pose"], odom.header.stamp)
        raw = data["imu"]
        if raw and self.gyro and self.accel:
            msg = Imu()
            msg.header.stamp = odom.header.stamp
            msg.header.frame_id = "imu_link"
            msg.orientation_covariance[0] = -1.0
            for vector, values, scale in [
                (msg.angular_velocity, raw["gyro"], self.gyro),
                (msg.linear_acceleration, raw["accel"], self.accel),
            ]:
                vector.x, vector.y, vector.z = [v * scale for v in values]
            self.imu.publish(msg)


if __name__ == "__main__":
    rclpy.init()
    rclpy.spin(Telemetry())
