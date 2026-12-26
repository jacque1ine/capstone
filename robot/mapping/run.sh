#!/usr/bin/env bash
# Run from any directory. The default starts only simulated hardware.
set -eo pipefail
cd "$(dirname "$0")/../.."
mode=${1:-mock}
if (( $# )); then shift; fi
host=${SCOUT_HOST:-127.0.0.1}
children=()
cleanup() {
  trap - EXIT INT TERM
  for pid in "${children[@]}"; do kill -TERM "$pid" 2>/dev/null || true; done
  wait || true
}
trap cleanup EXIT
trap 'exit 0' INT TERM
case "$mode" in
  mock)
    # Non-interactive shells can inherit an older system Node even with nvm installed.
    supports_vite() {
      node -e 'const [major, minor] = process.versions.node.split(".").map(Number)
        process.exit((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22 ? 0 : 1)' 2>/dev/null
    }
    if ! supports_vite; then
      export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
      if [[ -s "$NVM_DIR/nvm.sh" ]]; then
        source "$NVM_DIR/nvm.sh" --no-use
        nvm use --silent 24 || true
      fi
      if ! supports_vite; then
        echo "SCOUT needs a newer Node.js. Install Node 24 (nvm install 24), then rerun robot/mapping/run.sh." >&2
        exit 1
      fi
    fi
    echo "Running SCOUT with Node $(node -v)"
    python=.venv/bin/python
    npm --prefix app/frontend run tokens
    bridge=(--fake)
    mapping=(--telemetry http://127.0.0.1:9090/telemetry)
    ;;
  ros2|flir)
    python=/usr/bin/python3
    bridge=(--serial "${UGV_PORT:-/dev/serial0}")
    mapping=()
    if [[ $mode == ros2 ]]; then
      source /opt/ros/jazzy/setup.bash
      source robot/ros2/install/setup.bash
    else
      mapping=(--flir-url "${FLIR_URL:-http://flirpi.local:8000}")
    fi
    ;;
  *) echo 'Expected mock, ros2 or flir' >&2; exit 2 ;;
esac
# Refuse to combine a simulation with an already-running controller.
"$python" - "$host" "$mode" <<'PY'
import socket, sys
for port in ([9090, 9091, 5173] if sys.argv[2]=='mock' else [9090, 9091, 8080]):
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        s.bind((sys.argv[1],port))
PY
"$python" ugv01/bridge/bridge.py --host "$host" --port 9090 "${bridge[@]}" &
children+=($!)
if [[ $mode == ros2 ]]; then
  ros2 launch scout_mapping mapping.launch.py "$@" &
  children+=($!)
fi
"$python" -m robot.mapping.server --source "$mode" --host "$host" "${mapping[@]}" &
children+=($!)
if [[ $mode == mock ]]; then
  echo 'Open http://127.0.0.1:5173/?source=scout'
  app/frontend/node_modules/.bin/vite app/frontend --host "$host" --port 5173 --strictPort &
else
  "$python" -m http.server 8080 --bind "$host" --directory app/frontend/dist &
fi
children+=($!)
while true; do
  for pid in "${children[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then echo 'A service exited' >&2; exit 1; fi
  done
  sleep 1
done
