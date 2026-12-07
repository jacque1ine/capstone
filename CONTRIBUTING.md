# Working in this repo

The iPad app consumes bridge telemetry and separate thermal and radar feeds.

| Folder | Contents |
| --- | --- |
| `app/frontend/` | FireMap iPad app |
| `app/backend/` | Test-run log collector |
| `robot/` | TurtleBot 4 integration notes, synthetic feed and fixtures |
| `ugv01/` | Waveshare UGV01 bridge and diagnostics |
| `experiments/xm125-radar/` | XM125 tracking experiment and Pi service |
| `docs/` | Design brief, specs, decisions log and development plan |

Automatic review requests follow the active entries in [.github/CODEOWNERS](.github/CODEOWNERS).

## Day to day

```bash
# the app
cd app/frontend && npm install && npm run dev -- --host

# the log collector, on the test laptop
cd app/backend && npm start

# the robot
cd robot        # see robot/README.md
```

## Branches and commits

- Branch off `main`, named `<you>/<what>`: `robot/rosbridge-bringup`, `app/drive-screen`.
- Small commits with a real message. The subject says what changed; the body
  says why, if why is not obvious.
- Open a pull request against `main`. GitHub Actions runs the frontend tests,
  typecheck and production build before review. Fix failing checks before merging.
- Anything touching STOP, the speed caps or the watchdog gets a second pair of
  eyes, whichever folder it lands in.

## The one rule that crosses the line between the halves

The app sends drive commands at about 10 Hz while the joystick is held, then
one zero-speed command on release so the robot stops at once, and nothing
after that. The robot must **never depend** on that zero arriving: it stops by
itself when commands stop arriving. Neither side may remove the robot's
watchdog because the app now sends a stop on release: a tab that dies, a link
that drops or an iPad that sleeps sends nothing, and would leave the robot
driving. The release command is a zero `/cmd_vel`, not STOP, because STOP
makes the robot ignore driving for a moment. See `robot/README.md`.

## Changing a design value

Colours, type sizes, touch targets and radii live in
`docs/design/tokens.json`, and the app's Tailwind theme is generated from it.
Change the token, not the component.
