import uuid
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import (
    DeclareLaunchArgument,
    ExecuteProcess,
    IncludeLaunchDescription,
)
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    mapping = get_package_share_directory("scout_mapping") + "/launch/mapping.launch.py"
    return LaunchDescription(
        [
            DeclareLaunchArgument("odom_scale", default_value="1.0"),
            Node(package="scout_mapping", executable="simulation.py", output="screen"),
            IncludeLaunchDescription(
                PythonLaunchDescriptionSource(mapping),
                launch_arguments={
                    "simulation": "true",
                    "odom_scale": LaunchConfiguration("odom_scale"),
                }.items(),
            ),
            ExecuteProcess(
                cmd=[
                    "python3",
                    "-m",
                    "robot.mapping.server",
                    "--source",
                    "ros2",
                    "--host",
                    "0.0.0.0",
                    "--db",
                    f"/data/{uuid.uuid4().hex}.sqlite",
                ],
                output="screen",
            ),
        ]
    )
