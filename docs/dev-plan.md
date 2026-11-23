> Exported from the team's Google Doc "SCOUT Design Considerations and Engineering Specifications" (Development plan tab) on 2026-11-25. The Google Doc is the master copy; re-export when it changes.

# **Development plan**

How the team goes from the design to a working app on the iPad and TurtleBot4. Build in this order: each phase ends with a check, so problems show up early.

## **Phase 0: Decide and prepare**

* Pick the screen layout: Direction A, B or C.  
* Update the design screens to match the Decisions log: Ready screen with Resume, held End scan, stop on signal loss, 1-tap floor confirmation and the heat layer.  
* Confirm the TurtleBot4 runs ROS 2 Jazzy and can map a room with SLAM while driven from a laptop.  
* Work out how FLIR ONE Pro data reaches ROS 2\. The camera is built to plug into a phone, so this integration is the biggest technical unknown.  
* Put the robot, the iPad and a laptop on one Wi-Fi network.

**Done when:** one layout is chosen and the robot maps a room from a laptop.

## **Phase 1: Set up the repo and Claude Code**

* Create a GitHub repo and a React \+ TypeScript project with Vite.  
* Add CLAUDE.md: what the app is, the hard rules and how to run it.  
* Add a docs folder: specs.md and decisions.md exported from this doc with the export date, design-brief.md, design/tokens.json, design/screens (one image per screen) and design/source (the canvas files).  
* Open the project in Claude Code, from the desktop app or the terminal, and ask it to summarise the app and its hard rules before it writes any code.

**Done when:** Claude Code's summary matches the specs and the Decisions log.

## **Phase 2: Build the interface with fake data**

* Build the seven components first: icon, button, status pill, floor button, choice tile, header and floor map.  
* Build the screens from them in this order: Ready, Map, Drive, Save Home sheet, Signal lost state.  
* Feed the screens recorded or made-up map data, so no robot is needed yet.  
* Make it a PWA: full screen, landscape only, added to the iPad home screen.  
* Open it on the iPad over Wi-Fi and lock it to the app with Guided Access.  
* Have Claude Code screenshot each screen and compare it with the design images.  
* Usability round 1 with fake data: taps per task, task time and a glove test.

**Done when:** every core task works on the iPad within the tap budget.

## **Phase 3: Connect to the robot, read-only**

* Run rosbridge on the robot and connect to it from the app with roslibjs.  
* Show the live map, robot position, battery and connection state.  
* Show how old the data is, and grey out the map when the link drops.  
* Measure map delay and update rate.

**Done when:** the map shows within 500 ms, updates at least 5 times per second, and a lost link is flagged within 1 s.

## **Phase 4: Add control, safety first**

* Build STOP first, and test it before anything else can move the robot.  
* Add the joystick: send drive commands about 10 times per second while it is held, and nothing when it is released.  
* Add a watchdog on the robot that stops it when commands stop arriving.  
* Set the speeds: Slow 0.20 m/s, Fast 0.31 m/s.  
* Add Set Home and Return Home, using a navigation goal to the saved spot.

**Done when:** command delay is 200 ms or less, and the robot stops within 1 s of signal loss.

## **Phase 5: Scans, floors and heat**

* Add the scan lifecycle: START SCAN, held END SCAN, and RESUME SCAN after a crash.  
* Add the 1-tap floor confirmation for when the robot is set down on a new floor.  
* Add the heat layer on the map and the temperature readout on Drive.

**Done when:** a two-floor test space can be mapped in one scan, and the map survives an app restart.

## **Phase 6: Log, test and iterate**

* Turn on logging in test builds: the app event log and ros2 bag record, both tagged with the scan ID.  
* Run the spec tests and record a measured result against each red target.  
* Usability rounds 2 and 3: gloves, bright light, dim light, and firefighters if WFR allows.  
* Record every design change in the Decisions log.

**Done when:** every spec has a measured result, and the report can show 2 to 3 tested iterations.

## **Working with Claude Code**

* Give it one feature at a time, and ask for a plan before it writes code.  
* Read every change before you accept it, and commit often so you can undo.  
* Keep CLAUDE.md short and put detail in the docs folder.  
* When a decision changes, update this doc first, then the copy in the docs folder.  
* Test driving at low speed, away from people, with someone ready to stop the robot by hand.
