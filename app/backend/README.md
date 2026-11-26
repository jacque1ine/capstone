# app/backend

The app's own backend: a log collector for test runs. **Not** the robot — that
is `robot/`, and nothing here talks to ROS.

The iPad posts its event log here at the end of a scan, and this writes one
JSON file per scan. That is the whole job. It exists because `docs/specs.md` §9
asks for timestamped logs at ≥ 5 Hz to verify the latency and usability
targets, and the iPad is locked into the app with Guided Access, so the logs
cannot live there.

```bash
npm start                  # PORT=8787, writes to ./logs
LOG_DIR=/tmp/scout npm start
```

Then point a test build of the app at it:

```bash
VITE_LOG_ENDPOINT=http://<this-laptop>:8787 npm run dev   # in app/frontend
```

Only test builds ever call it. The firefighter build has logging off and never
opens a connection.

## Not here

- Anything that talks to the robot, rosbridge or ROS 2 → `robot/`
- Map storage of any kind. Maps are cleared when a scan ends (MFIPPA), and
  that rule does not stop being true because a laptop is involved.
