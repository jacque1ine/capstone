# Open questions

Things the app assumes that the team has not settled. Taken from the comments
on the Google Doc ("SCOUT Design Considerations and Engineering Specifications")
as of 2026-11-25, plus what building the interface surfaced.

Each one says what the app does today, so nobody has to read the code to find
out which way an unsettled question was answered.

## From the team's comments on the doc

**Does the robot stop on signal loss, or keep going?** The comment on the 1 s
auto-stop: *"this is debatable. im inclined to agree. if its fully autonomous
i think its fine. if its remote control i fear it will just continuously go
straight (or last control) if it loses connectivity."*

> The app assumes stop. The joystick sends one zero-speed command on release,
> but nothing depends on it: the robot's own watchdog stops it when commands
> stop arriving, which is the same mechanism that covers a lost link. The Signal lost state says "Robot
> stopped" and does **not** send it Home. If this changes, it changes on the
> robot, not in the app.

**Is 2 seconds the right staleness threshold?** The comment: *"ehh i disagree."*

> `STALE_AFTER_MS` in `src/config/specs.ts`, one line to change. Nothing else
> in the app assumes 2 s.

**How does authentication work?** The comment: *"more security means more
steps to start using the app... which firefighters don't have time to... we
should ask firefighters about how auth works for their ipads."* and
*"SHOULD JUST MIRROR CURRENT IPAD AUTH"*.

> The app has no login and assumes Guided Access on a paired iPad. Nothing in
> the code would have to move to add one, but a passcode mid-call would break
> the no-typing rule, so it should not be added without asking WFR first.

**Task-completion rate ≥ 90%:** *"i really like this and i think this will be
super important for us to justify the iPad app design."*

> The test-build event log records every tap, screen change and command with
> timestamps and the scan ID, which is what a timed task test needs. Download
> it with `window.scoutDownloadLog()` after a run.

**Distinguishing explored, unexplored, occupied and uncertain cells.** The
review called for the robot side to help measure this target.

> All four are drawn and in the legend: white floor, hatched unexplored, dark
> walls, dashed guessed walls.

## Surfaced while building

**The Home labels are a guess.** Front door, back door, side door, garage.
Confirm with WFR before a usability round; they are in
`src/config/placeholders.ts`.

**The heat blob radius is not real.** It currently scales with temperature so
a warm spot cannot paint a room-sized blob. The real radius comes from the
camera's field of view and its distance to the surface, once the thermal
projection exists.

**The thermal page reaches the camera by a second route.** The FLIR ONE Pro
now streams from a Raspberry Pi (github.com/tairamehta/flir-pi), and
`#/thermal` shows its pictures and readings by asking the Pi directly over
HTTP. That works, but it sits beside the contract in `robot/README.md`, where
the app talks to the robot only through rosbridge. Three things follow, none
settled:

> - **It goes over the internet by default.** The Pi has a public HTTPS
>   address (Tailscale Funnel), which is what lets the GitHub Pages build load
>   it: a secure page cannot load a plain-HTTP address. The cost is that the
>   Pi needs internet, and a fire scene may not have any. On the same Wi-Fi,
>   `VITE_THERMAL_URL=http://flirpi.local:8000` with the dev server needs no
>   internet. The address is one value, `THERMAL_FEED_URL` in
>   `src/config/placeholders.ts`.
> - **The address is public.** Anyone who has it can see the thermal and
>   normal camera pictures; there is no login. Fine for a lab, not for the
>   inside of someone's home (MFIPPA). Decide before any real use.
> - **How it is reached.** The thermal page is reached from the Ready screen
>   (THERMAL), to check the cameras before a scan. During a scan Drive shows
>   everything on it: the thermal and normal pictures side by side, either
>   one filling the stage with a tap (and back with another), the details
>   beside the enlarged thermal picture, and who is in view in the top bar.
> - **Drive shows the live picture.** With a feed, the Drive camera view is
>   the thermal picture and the readout is the hottest reading in it; without
>   one they fall back to the disconnected instrument and the robot's figure.
>   The heat layer on the map is still a placeholder.
> - **The camera's battery is unknown.** Neither the bridge nor the Pi
>   reports it, so the Thermal status pill shows a dash. The FLIR ONE Pro may
>   report its battery over USB; check on the Pi before relying on it.

**The radar reaches the app by the same second route, and has no screen.**
An XM125 radar (60 GHz) is plugged into the same Raspberry Pi as the thermal
camera (`robot/PiRadarFeed.ts`, server in `experiments/xm125-radar/radard.py`).
Everything said above about the thermal route applies: it goes over the
internet by default, the address is public with no login, and it is not
through rosbridge. The radar only supplements the camera's person detection
(`robot/presence.ts`): on Drive, "who is in view" adds the nearest distance
when the camera sees someone, and says "Someone in range" when only the radar
does. On top of that:

> - **Only while the robot is still.** The radar finds people by what moves,
>   so while the robot drives, walls look like people. Its readings count only
>   after the robot has held still for `RADAR_STILL.forS` (4 s, a placeholder
>   in `src/config/placeholders.ts`). Until then, and whenever the radar is
>   unreachable or simulated, the answer is the camera's alone.
> - **Distance only.** The radar has one antenna, so it cannot tell left from
>   right, and nothing from it can be placed on the floor map until the sensor
>   sweeps (a servo, or the robot turning) or a second one is added.
> - **Breathing and pulse are not used.** The server still reports them, but
>   they are not validated against a reference, and breathing is personal
>   information. Decide with the privacy question above before any use.

**The thermal picture uses the Pi's colour scale,** not `color.heatScale` from
the tokens. It runs black, purple, magenta, orange, yellow, white, so check it
against the rule that heat never reuses STOP red (specs.md 3).

**The hold length for END SCAN is 1.5 s** because the brief says so. It has
not been tried with structural gloves on.

**Following and Moved floors sit in the bottom bar, not the floor rail.** The
brief puts "Robot moved floors" near the floor rail. On an iPad Air (1180 ×
820) the rail is too short for the floor buttons at 116 pt plus those two, and
with four floors it is too short on the 11-inch iPad Pro as well.

> On the Map screen they are the bottom bar's right-hand controls, where Drive
> keeps its speed and joystick. The rail holds only floors, on Map and on
> Drive. Needs an entry in the Decisions log if the team keeps it.

**Topic names are unconfirmed.** `src/robot/RosRobotLink.ts` lists the usual
TurtleBot4 names with `confirmed: false` and the commands to check them on the
robot. Nothing is coded against them yet.

**No component gallery yet.** The design brief asks for a page showing every
component in every state at 1194 × 834. Worth building before usability
round 1.

**The Pi lidar map is a second link, like the thermal and radar feeds.** It
comes over HTTP from the Pi (`PI_MAP_URL`), not through rosbridge, and the Pi
does not drive the robot, so this source cannot be used with the joystick.
Replace it once the map and pose come from the robot's own bridge.

**People on the map assume every sensor faces forward.** The Pi places a
person using the camera's direction and the LiDAR's distance, which is only
right if the camera, radar and LiDAR all point the same way on the robot. The
mounting angles are settings on the Pi and have not been measured. People have
been placed in simulation only, not yet with a real person in front of the
robot. The source picker's tiles were narrowed to fit a fifth source.
