FROM ros:jazzy-ros-base
RUN apt-get update && apt-get install -y git python3-aiohttp python3-colcon-common-extensions ros-jazzy-slam-toolbox ros-jazzy-robot-localization && rm -rf /var/lib/apt/lists/*
WORKDIR /ws
RUN git clone --depth 1 https://github.com/Slamtec/sllidar_ros2.git src/sllidar_ros2
COPY src/scout_mapping src/scout_mapping
RUN . /opt/ros/jazzy/setup.sh && colcon build
