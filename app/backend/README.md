# Test-run log collector

Run the collector on the test laptop with `npm start` from `app/backend`.
It listens on port `8787` and writes to `./logs`. Set `PORT` or `LOG_DIR`
to override those defaults. `GET /health` reports whether the server is running.

The frontend's test panel exports a JSON array with **Download log**. To
store that export, POST a scan ID and its events to `/logs`. For example,
from the directory containing the downloaded file:

```sh
jq '{scanId: "bench-run-1", events: .}' scout-log.json |
  curl --fail-with-body -H 'Content-Type: application/json' \
    --data-binary @- http://localhost:8787/logs
```

A successful upload returns the event count. The collector writes one file per
scan, including the server's receive time in milliseconds since the Unix epoch.
Uploading the same ID replaces its previous snapshot after the new file is
complete. The request limit is 32 MiB.

Run `npm test` in this directory to exercise the HTTP endpoints with
temporary storage.
