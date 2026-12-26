"""Sample live ROS messages inside the simulation container. Does not drive."""

import json
import math
import urllib.request
import time


def main():
    import rclpy
    from nav_msgs.msg import OccupancyGrid, Odometry
    from sensor_msgs.msg import LaserScan
    from rclpy.qos import qos_profile_sensor_data
    from tf2_ros import Buffer, TransformListener
    from rclpy.time import Time

    rclpy.init()
    node = rclpy.create_node("scout_check")
    tf = Buffer()
    listener = TransformListener(tf, node)
    samples = {}
    arrivals = {}

    def record(topic, message):
        samples[topic].append(message)
        arrivals[topic].append(time.monotonic())

    def watch(topic, kind):
        samples[topic] = []
        arrivals[topic] = []
        node.create_subscription(
            kind, topic, lambda msg: record(topic, msg), qos_profile_sensor_data
        )

    watch("/scan", LaserScan)
    watch("/odom", Odometry)
    watch("/map", OccupancyGrid)
    start = time.monotonic()
    while time.monotonic() - start < 5:
        rclpy.spin_once(node, timeout_sec=0.1)
    for topic, messages in samples.items():
        if not messages:
            raise SystemExit(f"Missing {topic}")
        times = arrivals[topic]
        if len(times) < 2:
            raise SystemExit(f"Only one {topic} message. Retry after discovery.")
        rate = (len(times) - 1) / (times[-1] - times[0])
        print(f"{topic} {rate:.1f} Hz")
    publishers = node.get_publishers_info_by_topic("/map")
    if [p.node_name for p in publishers] != ["slam_toolbox"]:
        raise SystemExit("Expected only slam_toolbox to publish /map")
    scan = samples["/scan"][-1]
    if len(scan.ranges) != 360 or not all(
        math.isfinite(d) and d > 0 for d in scan.ranges
    ):
        raise SystemExit("Unexpected simulated laser readings")
    print(
        "Laser metres (back/right/front/left):",
        *[round(x, 3) for x in scan.ranges[::90]],
    )
    grid = samples["/map"][-1]
    print(
        f"SLAM Toolbox: {grid.info.width} x {grid.info.height} cells, {grid.info.resolution:.3f} m/cell"
    )
    if not {0, 100}.issubset(grid.data):
        raise SystemExit("No mapped walls or free space")
    odom = samples["/odom"][-1].pose.pose.position
    corrected = tf.lookup_transform("map", "base_link", Time()).transform.translation
    print(
        f"Odometry ({odom.x:.3f}, {odom.y:.3f}) m; map pose ({corrected.x:.3f}, {corrected.y:.3f}) m"
    )
    with urllib.request.urlopen(
        "http://127.0.0.1:9090/telemetry", timeout=1
    ) as response:
        x, y, _ = json.load(response)["pose"]
    print(f"Simulated position ({x:.3f}, {y:.3f}) m")
    print(
        f"Approximate error while stationary: odom {math.hypot(odom.x-x,odom.y-y):.3f} m, SLAM {math.hypot(corrected.x-x,corrected.y-y):.3f} m"
    )
    listener.unregister()
    node.destroy_node()
    rclpy.shutdown()


if __name__ == "__main__":
    main()
