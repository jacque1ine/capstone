"""ROS stays optional. Only the executor thread touches the subscriptions."""

import asyncio
import math
import time
from .protocol import grid, pose, health


def seconds(stamp):
    return stamp.sec + stamp.nanosec * 1e-9


def yaw(q):
    return math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


def convert(message, version):
    info = message.info
    origin = info.origin
    return grid(
        memoryview(message.data).cast("B"),
        info.width,
        info.height,
        info.resolution,
        dict(x=origin.position.x, y=origin.position.y),
        version,
        seconds(message.header.stamp),
        yaw(origin.orientation),
    )


def diagnostics(now, scan, odom, tf, mapped):
    lidar = 0 <= now - scan < 1
    tracks = 0 <= now - odom < 0.5
    return health(
        lidar and tracks,
        lidar and tracks and -0.5 <= now - tf < 1,
        not 0 <= now - mapped < 4,
        lidar=lidar,
        odometry=tracks,
    )


async def ros2():
    import rclpy
    from rclpy.time import Time
    from rclpy.qos import QoSProfile, DurabilityPolicy, qos_profile_sensor_data
    from sensor_msgs.msg import LaserScan
    from nav_msgs.msg import OccupancyGrid, Odometry
    from tf2_ros import Buffer, TransformListener, TransformException
    from rclpy.signals import SignalHandlerOptions

    rclpy.init(signal_handler_options=SignalHandlerOptions.NO)
    node = rclpy.create_node("scout_stream")
    buffer = Buffer()
    listener = TransformListener(buffer, node)
    latest = {}

    def subscribe(topic, kind, qos):
        node.create_subscription(
            kind, topic, lambda msg: latest.update({topic: msg}), qos
        )

    subscribe(
        "/map",
        OccupancyGrid,
        QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL),
    )
    subscribe("/scan", LaserScan, qos_profile_sensor_data)
    subscribe("/odom", Odometry, qos_profile_sensor_data)

    def stamp(topic):
        return seconds(latest[topic].header.stamp) if topic in latest else -math.inf

    version = 0
    mapped = -math.inf
    next_status = next_pose = 0
    trail = []

    def spin():
        nonlocal version, mapped, next_status, next_pose
        rclpy.spin_once(node, timeout_sec=0.03)
        events = []
        if "/map" in latest:
            version += 1
            mapped = stamp("/map")
            events.append(convert(latest.pop("/map"), version))
        now = time.time()
        if now >= next_pose:
            next_pose = now + 0.095
            try:
                transform = buffer.lookup_transform("map", "base_link", Time())
                timestamp = seconds(transform.header.stamp)
            except TransformException:
                timestamp = -math.inf
            status = diagnostics(now, stamp("/scan"), stamp("/odom"), timestamp, mapped)
            if status["localized"]:
                t = transform.transform
                xy = [t.translation.x, t.translation.y]
                if not trail or math.dist(trail[-1], xy) > 0.05:
                    trail.append(xy)
                    del trail[:-500]
                events.append(
                    pose(*xy, yaw(t.rotation), timestamp, trail_m=trail.copy())
                )
            if now >= next_status:
                next_status = now + 1
                events.append(status)
        return events

    try:
        while rclpy.ok():
            task = asyncio.create_task(asyncio.to_thread(spin))
            try:
                batch = await asyncio.shield(task)
            except asyncio.CancelledError:
                await task
                raise
            for event in batch:
                yield event
    finally:
        listener.unregister()
        node.destroy_node()
        rclpy.try_shutdown()
