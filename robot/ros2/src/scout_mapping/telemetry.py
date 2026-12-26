#!/usr/bin/env python3
import json
import time
import urllib.request

import rclpy
from rclpy.node import Node
from geometry_msgs.msg import TransformStamped
from nav_msgs.msg import Odometry
from sensor_msgs.msg import Imu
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
        self.last = None
        self.create_timer(0.05, self.poll)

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
        self.odom.publish(odom)
        if self.tf:
            transform = TransformStamped(header=odom.header, child_frame_id="base_link")
            p = odom.pose.pose
            transform.transform.translation.x = p.position.x
            transform.transform.translation.y = p.position.y
            transform.transform.rotation = p.orientation
            self.tf.sendTransform(transform)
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
