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

**Distinguishing explored / unexplored / occupied / uncertain:** *"this would
be more a michelle/taira/kasia moment to measure success."*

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
> - **How it is reached.** From the Ready screen (THERMAL), and from the
>   camera view on Drive (the button that says whether anybody is seen). It is
>   not a third nav tab: on Drive the bottom bar has no room for one without
>   squeezing Home and the joystick.
> - **Drive shows the live picture.** With a feed, the Drive camera view is
>   the thermal picture and the readout is the hottest reading in it; without
>   one they fall back to the disconnected instrument and the robot's figure.
>   The heat layer on the map is still a placeholder.

**The radar page reaches the radar the same second route.** An XM125 radar
(60 GHz) is plugged into the same Raspberry Pi as the thermal camera, and
`#/radar` shows who is in front of the robot, how far away, and their
breathing, by asking the Pi directly (`robot/PiRadarFeed.ts`, server in
`experiments/xm125-radar/radard.py`). Everything said above about the thermal
route applies: it goes over the internet by default, the address is public
with no login, and it is not through rosbridge. On top of that:

> - **Distance only.** The radar has one antenna, so it cannot tell left from
>   right. People are drawn as bands across its view, not as points, and
>   nothing from it can be placed on the floor map until the sensor sweeps
>   (a servo, or the robot turning) or a second one is added.
> - **Breathing and pulse are not validated.** They are right on simulated
>   data. On the real sensor, distance and presence work, but neither reading
>   has been checked against a reference, and pulse rarely passes its own
>   quality check. The page never shows an untrusted figure as a number.
> - **Vitals need stillness.** The person must hold still for 10 to 15 s and
>   the robot must not be moving or vibrating.
> - **Breathing is personal information.** Decide with the privacy question
>   above before any real use.
> - **How it is reached.** From the Ready screen (RADAR), and during a scan
>   from the thermal page. Like thermal, it is not a third nav tab.

**The thermal picture uses the Pi's colour scale,** not `color.heatScale` from
the tokens. It runs black, purple, magenta, orange, yellow, white, so check it
against the rule that heat never reuses STOP red (specs.md 3).

**The hold length for END SCAN is 1.5 s** because the brief says so. It has
not been tried with structural gloves on.

**Topic names are unconfirmed.** `src/robot/RosRobotLink.ts` lists the usual
TurtleBot4 names with `confirmed: false` and the commands to check them on the
robot. Nothing is coded against them yet.

**No component gallery yet.** The design brief asks for a page showing every
component in every state at 1194 × 834. Worth building before usability
round 1.
