# SCOUT

SCOUT is a SYDE 461/462 capstone prototype for Waterloo Fire Rescue. Its landscape iPad app shows a TurtleBot4’s floor maps and thermal camera images. Choose **Simulated robot** on the Ready screen to try driving and saving a Home point. **Recorded feed** replays map data in the browser. **Live feed** reads map data over WebSocket. Both feeds are read-only.

[Open the app](https://jacque1ine.github.io/capstone/) · [Component gallery](https://jacque1ine.github.io/capstone/#/gallery)

## Run locally

With Node.js 22, run these commands from the repository root.

```bash
cd app/frontend
npm ci
npm run dev
```

On an iPad connected to the same Wi-Fi, open the printed Network URL in Safari. To check a change, run `npm test` and `npm run build` from `app/frontend`. The build includes typechecking.

## Project guide

- [iPad app](app/frontend/) — React, TypeScript and Vite. The [architecture guide](docs/architecture.md) explains how screens, state and robot links fit together.
- [Test-run log collector](app/backend/README.md) — receives event logs during field tests.
- [Robot setup](robot/README.md) — TurtleBot4 bringup and feed instructions.
- [Contributing](CONTRIBUTING.md) · [Interface rules](CLAUDE.md) · [Engineering specs](docs/specs.md)
