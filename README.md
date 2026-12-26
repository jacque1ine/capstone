# SCOUT

[Run the combined LiDAR and drive simulation or deploy to the Pi](docs/mapping.md)

SCOUT is a SYDE 461/462 capstone prototype for Waterloo Fire Rescue. FireMap
is the landscape iPad app. It can display a map and robot pose, show thermal
and visible-light images, and send drive and STOP commands to the Waveshare
UGV01 through a local bridge. The UGV01 shows its driven path. The synthetic
replay supplies an occupancy grid for reviewing the mapping interface.

[Open the online demo](https://jacque1ine.github.io/capstone/) · [Component gallery](https://jacque1ine.github.io/capstone/#/gallery)

## Interface design

[Open the FireMap Figma file](https://www.figma.com/design/UKO5OP4z8NUNXgujAyJpRK/FireMap) to compare the original wireframes, the prototype layouts, and the shipped Drive controls.

## Demo modes

Choose a data source on the Ready screen. The app remembers your selection.
The simulated and recorded modes work without connected hardware.

| Mode | What it shows |
| --- | --- |
| Simulated robot | Interactive scan with simulated mapping, driving, Home, and STOP. |
| Recorded feed | Read-only replay of a synthetic room map and robot pose, bundled with the app. |
| Live feed | Read-only map and pose data from a compatible WebSocket server. |
| UGV01 robot | Drive, STOP, battery and dead-reckoned path through the UGV01 bridge. |

Share a link with a mode selected by adding `?source=simulated` or
`?source=recorded` to the demo URL.

## Run locally

Use Node.js 22.22.2 or later in the 22.x line, or Node.js 24.15 or later in the
24.x line. Run these commands from the repository root.

```bash
cd app/frontend
npm ci
npm run dev
```

Open Vite's Local URL on your computer. For an iPad on the same Wi-Fi, open the
printed Network URL in Safari and rotate to landscape. To install the online
demo as a full-screen web app, open it in Safari and choose **Share → Add to
Home Screen**.

### Connect a local feed

Start the synthetic WebSocket server in a second terminal, then choose **Live
feed** in the local app. The app connects to port `9090` at `/ws` on the same
host as the page. Set `VITE_SYNTHETIC_WS` before starting Vite to use a different
WebSocket URL. Open `/?synthetic` on the local server to inspect the feed directly.
[Synthetic feed setup](robot/README.md#run-the-synthetic-feed)

For the UGV01, start the bridge and select **UGV01 robot**. The bridge can
also run with a simulated chassis for a local check of driving and telemetry.
[UGV01 bridge setup](ugv01/README.md)

The thermal camera uses a separate Raspberry Pi feed. Open **Thermal** from
Ready. For a local test, set `VITE_THERMAL_URL` to the Pi's base URL before
starting Vite. [Thermal integration notes](docs/open-questions.md)

The radar uses the same Pi. It has no screen of its own: on Drive it adds to
the thermal camera's "who is in view" reading, with a distance, once the robot
has held still for a few seconds. For a local test, set `VITE_RADAR_URL` the
same way. [Radar server and setup](experiments/xm125-radar/README.md)

### Run checks and collect logs

From `app/frontend`, run `npm run typecheck`, `npm test`, and `npm run build`.
GitHub Actions runs the same checks and deploys the app to GitHub Pages from
`main`. [Deployment workflow](.github/workflows/deploy.yml)

In a dev build, use the **test** panel in Simulated robot mode to simulate
signal loss, low batteries, or the robot being lifted. Use **Download log** in
the panel or call `window.scoutDownloadLog()` in the browser console to export
the test log. [Test-run log collector](app/backend/README.md)

## Repository layout

| Path | Contents |
| --- | --- |
| [`app/frontend/`](app/frontend/) | FireMap iPad app built with React, TypeScript, and Vite. |
| [`app/backend/`](app/backend/README.md) | Optional log collector for test runs. |
| [`robot/`](robot/README.md) | Robot-side integration notes, synthetic feed server, and fixtures. |
| [`ugv01/`](ugv01/README.md) | Waveshare bridge, hardware diagnostics and path plot. |
| [`experiments/xm125-radar/`](experiments/xm125-radar/README.md) | XM125 radar experiment, simulator and Pi service. |
| [`docs/`](docs/) | Design brief, engineering specs, decisions log, and development plan. The team's Google Doc is the master copy. |

See the project guides for the app's interface and safety rules, architecture,
and contribution process. [Interface rules](CLAUDE.md) · [Engineering specs](docs/specs.md) · [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md)
