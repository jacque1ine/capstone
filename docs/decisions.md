> Exported from the team's Google Doc "SCOUT Design Considerations and Engineering Specifications" (Decisions log tab) on 2026-11-25. The Google Doc is the master copy; re-export when it changes.

# **Decisions log**

Each design decision, why it was made and its status. When a decision changes, add a new entry rather than editing the old one, so the history stays visible.

| Date | Decision | Why | Status | Affects |
| :---- | :---- | :---- | :---- | :---- |
| 2026-11-25 | One robot is paired to one iPad, set up once. No station, truck or call selection. | Simplest setup for the prototype. Truck pairing, a dispatch link and multi-truck viewing move to future work. | Agreed | Usability (tap budget); Cybersecurity |
| 2026-11-25 | A trip is one scan: START SCAN begins it and a held END SCAN ends it. The robot keeps the map until then, and the app offers RESUME SCAN after a crash. | Marks each trip without typing. A crash or iPad sleep mid-call must not lose the map. | Agreed; auto-end time to set with WFR | Map; Software (recovery ≤ 30 s) |
| 2026-11-25 | No maps or Home points are kept between trips. | Firefighters don't need old maps, and it avoids storing interior maps of private homes (MFIPPA). | Agreed | Cybersecurity and Privacy |
| 2026-11-25 | Test logs are recorded only in test builds, timestamped, kept by the team for analysis and deleted after a set period. | Needed to verify latency, update-rate and usability targets. | Agreed; retention period to set | Software (logging ≥ 5 Hz) |
| 2026-11-25 | No app login. The prototype iPad is locked to the app with Guided Access; a PIN protects admin actions such as re-pairing. | Face ID with a mask doesn't work on iPad and Touch ID fails with gloves; typing a passcode mid-call breaks the no-typing rule. | To confirm with WFR's current iPad sign-in | Cybersecurity (authentication) |
| 2026-11-24 | On signal loss the robot stops within 1 s; it does not drive Home on its own. | A remote-controlled robot could keep following its last command. | Agreed | Fail-safe; Signal lost screen |
| 2026-11-25 | Crews carry the robot between floors and confirm the floor in 1 tap. | The TurtleBot4 cannot climb stairs. | Agreed unless floor detection is added | Map; tap budget |
| 2026-11-24 | Light, high-contrast screens instead of a dark theme. | Dark text on a light background reads faster and more accurately, in daylight and in the dark. | Agreed; test a dimmed night version | Design variables |
| 2026-11-24 | Map-first screen layout, with controls around the map. | Map-centric robot interfaces give better location and status awareness, and fire and military apps use this pattern. | Team to pick Direction A, B or C | Design variables |
| 2026-11-24 | Tap budget of 0–2 taps per core task; STOP is always 1 tap on every screen. | Time pressure on scene. Stricter than the ≤ 3 taps target. | Agreed | Firefighter Usability |
| 2026-11-25 | Direction A: the map fills the screen, with floating controls for floors, status and actions. | Best fit with the map-centric research and with fire and military apps such as ATAK and Tablet Command. | Agreed | Design variables; all screens |
