from pathlib import Path
from ament_index_python.packages import get_package_share_directory as share
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.conditions import IfCondition, UnlessCondition
from launch.substitutions import LaunchConfiguration as Arg
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue


def generate_launch_description():
    config = Path(share("scout_mapping")) / "config"
    defaults = dict(
        simulation="false",
        odom_scale="1.0",
        port="/dev/ttyUSB0",
        baud="115200",
        ekf="false",
        gyro_scale="0.0",
        accel_scale="0.0",
        url="http://127.0.0.1:9090/telemetry",
    )
    nodes = []
    for child in ("laser", "imu_link"):
        args = ["--frame-id", "base_link", "--child-frame-id", child]
        for axis in ("x", "y", "z", "roll", "pitch", "yaw"):
            name = child + "_" + axis
            defaults[name] = "0.0"
            args.extend(["--" + axis, Arg(name)])
        nodes.append(
            Node(
                package="tf2_ros",
                executable="static_transform_publisher",
                name=child + "_mount",
                arguments=args,
            )
        )
    nodes.extend(
        [
            Node(
                package="sllidar_ros2",
                executable="sllidar_node",
                condition=UnlessCondition(Arg("simulation")),
                parameters=[
                    dict(
                        serial_port=Arg("port"),
                        serial_baudrate=ParameterValue(Arg("baud"), value_type=int),
                        frame_id="laser",
                        angle_compensate=True,
                    )
                ],
            ),
            Node(
                package="scout_mapping",
                executable="telemetry.py",
                parameters=[
                    {
                        k: ParameterValue(Arg(k), value_type=t)
                        for k, t in dict(
                            simulation=bool,
                            odom_scale=float,
                            laser_x=float,
                            laser_y=float,
                            laser_yaw=float,
                            ekf=bool,
                            url=str,
                            gyro_scale=float,
                            accel_scale=float,
                        ).items()
                    }
                ],
            ),
            Node(
                package="robot_localization",
                executable="ekf_node",
                name="ekf",
                condition=IfCondition(Arg("ekf")),
                parameters=[str(config / "ekf.yaml")],
                remappings=[("odometry/filtered", "/odom")],
            ),
            IncludeLaunchDescription(
                PythonLaunchDescriptionSource(
                    share("slam_toolbox") + "/launch/online_async_launch.py"
                ),
                launch_arguments=dict(
                    use_sim_time="false", slam_params_file=str(config / "slam.yaml")
                ).items(),
            ),
        ]
    )
    return LaunchDescription(
        [DeclareLaunchArgument(k, default_value=v) for k, v in defaults.items()] + nodes
    )
