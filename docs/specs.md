> Exported from the team's Google Doc "SCOUT Design Considerations and Engineering Specifications" (specs tab) on 2026-11-25. The Google Doc is the master copy; re-export when it changes.

# **SCOUT Design Considerations and Engineering Specifications**

**Purpose:** Working notes for the SYDE 461 Design Analysis Report covering the complete robot–sensor–mapping–iPad system.  
**IMPORTANT: Every value shown in red is a preliminary, realistic design target—not a verified result. Verify and justify each value using firefighter/stakeholder feedback, cited literature or standards, manufacturer specifications, and testing before including it as a final engineering specification.**

## **1\. Firefighter Usability**

- Critical robot status, hazards, and connection state should be identifiable within **5 seconds**.  
- Interactive controls should be at least **44 × 44 points** (Apple's recommended minimum); glove testing may justify larger controls.  
- iPad app design target: **64 × 64 pt** for every control and **116 × 116 pt** for critical controls (STOP, Drive, Start scan, floor buttons), to be confirmed by glove testing.  
- A common action should require no more than **3 taps**.  
- Core-task tap budget for the iPad app: **0 taps** to see the floor the robot is on, **1 tap** to switch floors, take manual control, send the robot Home or stop it, and **2 taps** to save Home.  
- Representative users should complete critical tasks with at least a **90% task-completion rate**.  
- The interface should avoid reliance on colour alone and should clearly distinguish live, stale, and uncertain data.  
- Tap success with WFR structural gloves, or an approved touchscreen method: **≥ 95%**.  
- Text-entry fields required during a call: **none**.  
- Text size: smallest **≥ 15 pt**, body **≥ 18 pt**; contrast **≥ 7:1** for primary text and controls and **≥ 4.5:1** for all text (WCAG 2.2).  
- System Usability Scale (SUS) score: **≥ 80**.

## **2\. Map Accuracy and Usefulness**

- Robot-position error: **≤ 0.20 m** in a representative indoor test environment.  
- Obstacle-location error: **≤ 0.20 m** for obstacles intersecting the LiDAR scan plane.  
- Occupancy-grid resolution: **0.05 m/cell**.  
- Detection of relevant obstacles in a defined test course: **≥ 90%**.  
- Show one floor at a time and support at least **4 floors** (basement plus three).  
- The TurtleBot4 cannot climb stairs, so crews carry it between floors; the app confirms the robot's floor in **1 tap** when it is set down, unless floor detection is added.  
- Map should visually distinguish explored, unexplored, occupied, and uncertain regions.

## **3\. Thermal-Data Performance**

- Temperature error: **≤ ±3°C or 5%, whichever is greater** under the FLIR ONE Pro's specified measurement conditions.  
- Thermal-data update rate: **≥ 5 Hz**; the FLIR ONE Pro's manufacturer-listed image frequency is **8.7 Hz**.  
- Thermal-to-map spatial alignment error: **≤ 0.25 m** in the defined test environment.  
- Detect and display a **100°C heat source from at least 3 m** under controlled laboratory conditions.  
- Allow at least **60 seconds** after startup before evaluating temperature accuracy, consistent with the FLIR specification.  
- Show thermal readings as a heat layer on the floor map and as a temperature readout on the Drive screen; the heat colour scale must not reuse the red reserved for STOP.

The FLIR ONE Pro is specified for an object-temperature range of **−20°C to 400°C**, but its device operating-temperature range is only **0°C to 35°C**. The prototype must not be described as suitable for direct fireground exposure.

## **4\. Communication Reliability**

- Command latency: **≤ 200 ms** under normal test-network conditions.  
- End-to-end map-display latency: **≤ 500 ms**.  
- Indoor communication range: **≥ 20 m** through at least one typical interior wall in the defined test environment.  
- Connection availability during a representative mission: **≥ 95%**.  
- Connection-loss warning displayed within **1 second**.  
- Automatic reconnection within **5 seconds** after the network becomes available again.

## **5\. Fail-Safe Behaviour and Safety**

- Robot commanded to stop within **1 second** of communication loss.  
- At the TurtleBot4 safe-mode maximum speed, stopping distance following connection-loss detection should not exceed **0.31 m** plus physical braking distance.  
- Sensor or map data older than **2 seconds** should be visibly labelled stale.  
- When the link drops, the app greys out the map, shows how long since the last update, and states what the robot will do next.  
- Emergency stop should be accessible in **one action**.  
- In the iPad app, STOP is visible on every incident screen in the same place, and manual driving is hold-to-drive: releasing the joystick stops the robot.  
- Low-battery warning should appear at **20% remaining charge**.  
- Show the FLIR ONE Pro battery separately from the robot battery, since it may run out first.  
- Nominal obstacle-clearance distance during assisted navigation: **≥ 0.30 m**.

## **6\. Robot Mobility**

- Fit through a doorway at least **0.80 m wide**; the TurtleBot4 is approximately **0.339 m wide**.  
- Limit the initial prototype test course to floor discontinuities of **≤ 5 mm** unless testing demonstrates greater capability; published ground clearance is **4.5 mm**.  
- Initial slope target: **≤ 5°** on a dry, firm indoor surface.  
- Normal mapping speed: **≤ 0.20 m/s**.  
- Hard speed limit in safe mode: **0.31 m/s**, matching the published TurtleBot4 safe-mode maximum.  
- iPad Drive control speeds: Slow \= **0.20 m/s**, Fast \= **0.31 m/s**.  
- Map a representative **10 m × 10 m room within 5 minutes**.

## **7\. Power and Mission Duration**

- Complete one continuous **30-minute mission** with at least **20% system battery remaining**.  
- Target integrated-system runtime: **≥ 60 minutes** before recharge or battery replacement.  
- Robot-only operating time should be checked against the published TurtleBot4 range of **2.5–4 hours depending on load**.  
- The standalone FLIR ONE Pro battery is listed at approximately **1 hour**, making it a likely system-runtime constraint unless continuously powered.  
- Displayed battery estimate should be within **±10 percentage points** of the reported battery state.  
- iPad battery life during active use at full screen brightness: **≥ 4 hours**.

## **8\. Environmental Operating Envelope**

- SYDE 461/462 prototype testing should be limited to indoor, non-fire laboratory conditions between **0°C and 35°C**, consistent with the FLIR ONE Pro operating range.  
- Initial testing should use dry floors and avoid direct water, flame, dense debris, stairs, and corrosive environments.  
- Any future claim of smoke performance should be supported by controlled testing at defined visibility or smoke-density levels.

## **9\. Software Architecture and Compatibility**

- Support the team's selected **ROS 2 Jazzy on Ubuntu 24.04** environment.  
- Interface launch time: **≤ 15 seconds** after the server and network are available.  
- Recovery following software restart: **≤ 30 seconds**.  
- Map and robot-status display update rate: **≥ 5 Hz**.  
- Log robot pose, thermal reading, map state, battery, and connection status at **≥ 5 Hz** with synchronized timestamps.  
- Support the target iPad in landscape orientation without horizontal scrolling.

## **10\. Cybersecurity and Privacy**

- Require authentication before enabling motion control.  
- Proposed: no separate app login. Use the iPad's existing passcode or Face ID, mirroring current WFR iPad sign-in, and keep one iPad permanently paired to one robot, with re-pairing behind a PIN. Confirm with WFR.  
- Separate view-only and control access where feasible.  
- One iPad is paired to one robot; viewing from other iPads is out of scope for the prototype.  
- Use encrypted communication for any network that is not a controlled local test network.  
- Do not store maps or recordings longer than required for testing without a defined retention process.  
- Interior maps of private homes are personal information under Ontario's MFIPPA: maps are cleared when a scan ends, and testing logs follow a defined retention period.

## **11\. Cost and Feasibility**

- Additional prototype hardware budget, excluding the existing TurtleBot4 and iPad: **≤ CAD \$1,500**.  
- Required components should be obtainable within **4 weeks**.  
- System setup time before a test: **≤ 10 minutes**.  
- Basic operator training: **≤ 60 minutes**.

## **12\. Sustainability**

### **Social**

Evaluate firefighter situational awareness, accessibility, training burden, possible reductions in risk, and the danger of misleading or incomplete data.

### **Environmental**

Evaluate battery use, energy consumption, electronic waste, repairability, component lifespan, and reuse of modular hardware.

### **Economic**

Evaluate acquisition and maintenance costs, replacement parts, financial accessibility for fire departments, and potential reductions in injury or property damage.

## **Constraints**

- Use of the TurtleBot4 and ROS 2 platform.  
- iPad as the intended display device.  
- Available FLIR ONE Pro and other team-selected sensors.  
- Team budget, academic schedule, and RoboHub access requirements.  
- No testing in an actual burning structure.  
- TurtleBot4 environmental, mobility, power, and communication limitations.  
- Residential buildings only (detached, semi-detached and townhouses); no condos or high-rises.  
- The iPad is used only outside the hazard zone; only the robot enters the building.  
- Ontario rules: MFIPPA (privacy), AODA (accessibility) and ISED Canada licence-exempt radio rules.

## **Design Variables**

- Web app/PWA versus native iPad application.  
- Map layers, symbols, colour scales, and alert hierarchy.  
- Thermal-data projection and spatial-alignment method.  
- Robot speed, sensor placement, update rates, and communication protocol.  
- Onboard versus remote processing.  
- Ultrasonic, LiDAR, camera, or radar sensing combinations.  
- Light versus dark screen theme, to be tested outdoors and at night.  
- Screen layout: map-first with floating controls, sidebar, or bottom dock (look-and-feel Directions A to C).

## **Suggested Engineering Specification Table**

| Stakeholder need | Engineering specification | Preliminary target | Basis to verify | Validation method |
| :---- | :---- | :---- | :---- | :---- |
| See hazards promptly | End-to-end map latency | **≤ 500 ms** | User testing and network capability | Timestamped system test |
| Understand the map under stress | Hazard-identification time | **≤ 5 s** | Firefighter feedback | Timed usability test |
| Trust displayed temperatures | Temperature error | **≤ ±3°C or 5%** | FLIR datasheet and intended use | Reference-instrument comparison |
| Control the robot responsively | Command latency | **≤ 200 ms** | Teleoperation testing | Timestamped response test |
| Handle connection loss safely | Automatic-stop command delay | **≤ 1 s** | Hazard analysis | Controlled disconnect test |
| Complete an assessment | Integrated-system runtime | **≥ 60 min** | Mission duration and power budget | Full-load runtime test |
| Act quickly under stress | Taps per core task | **≤ 2 (STOP: 1\)** | Tap-budget analysis | Task analysis and timed usability test |
| Operate with gloves on | Control size and glove tap success | **≥ 64 pt; ≥ 95%** | Apple guidance and glove studies | Glove test with WFR structural gloves |

## **Sources Used to Set Initial Values**

- FLIR ONE Pro manufacturer datasheet: 160 × 120 sensor, 8.7 Hz image frequency, ±3°C or 5% typical accuracy under specified conditions, 0–35°C operating range, and approximately 1-hour battery operation.  
- TurtleBot4 user manual: 342 × 339 × 351 mm size, 4.5 mm ground clearance, 0.31 m/s safe-mode maximum speed, and 2.5–4 hour operating time depending on load.  
- Apple interface guidance: minimum 44 × 44 point hit targets.  
- ROS 2 occupancy-grid convention and common SLAM configurations: 0.05 m/cell used as an initial mapping-resolution target.  
- Waterloo Fire Rescue Fire Master Plan (2023): 4 stations; standard response of at least one truck staffed by four firefighters.  
- WCAG 2.2 (W3C): text contrast 4.5:1 (AA) and 7:1 (AAA); target size 24 × 24 px (AA) and 44 × 44 px (AAA).  
- Lykins, University of Washington: structural firefighting gloves hinder fine motor tasks compared with bare hands.  
- Piepenbrock et al. (2013) and Dobres et al. (2017): dark text on a light background is read more accurately and quickly.

## **Required Next Step Before Finalizing**

**Replace or confirm every red target after stakeholder review and prototype testing. The final report must distinguish manufacturer specifications, proposed design targets, and measured project results.**
