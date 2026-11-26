/**
 * The app's backend: a log collector for test runs.
 *
 * specs.md 9 asks for robot pose, thermal reading, map state, battery and
 * connection status logged at >= 5 Hz with synchronised timestamps, and the
 * decisions log says those logs are kept by the team and deleted after a set
 * period. The iPad cannot be the place they live: it is locked into the app
 * with Guided Access, and a crash would take the log with it.
 *
 * So a test build posts its event log here and this writes it to disk, one
 * file per scan, next to the ros2 bag the robot records. Nothing else: this
 * is not in the path of anything the robot does, and the firefighter build
 * never talks to it.
 *
 * Run it on the laptop that is already on the test network:
 *   npm start            (PORT=8787 by default)
 * and point the iPad at it with VITE_LOG_ENDPOINT=http://<laptop>:8787
 */
import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const PORT = Number(process.env.PORT ?? 8787)
const LOG_DIR = process.env.LOG_DIR ?? 'logs'

/** A scan ID becomes a filename, so it may only be these characters. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,120}$/

const server = createServer(async (request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    return send(response, 200, { ok: true })
  }

  if (request.method === 'POST' && request.url === '/logs') {
    try {
      const body = await readBody(request)
      const { scanId, events } = JSON.parse(body)

      if (!SAFE_ID.test(String(scanId ?? ''))) {
        return send(response, 400, { error: 'scanId missing or not a safe filename' })
      }
      if (!Array.isArray(events)) {
        return send(response, 400, { error: 'events must be an array' })
      }

      await mkdir(LOG_DIR, { recursive: true })
      const file = join(LOG_DIR, `${scanId}.json`)
      await writeFile(file, JSON.stringify({ scanId, received: Date.now(), events }, null, 2))
      console.log(`${events.length} events → ${file}`)
      return send(response, 200, { ok: true, events: events.length })
    } catch (error) {
      return send(response, 400, { error: String(error) })
    }
  }

  send(response, 404, { error: 'not found' })
})

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = ''
    request.setEncoding('utf8')
    request.on('data', (chunk) => {
      body += chunk
      // A scan's log is large but not unbounded: refuse anything absurd.
      if (body.length > 32 * 1024 * 1024) {
        reject(new Error('log too large'))
        request.destroy()
      }
    })
    request.on('end', () => resolve(body))
    request.on('error', reject)
  })
}

function send(response, status, body) {
  const json = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json',
    // The iPad serves the app from somewhere else on the test network.
    'access-control-allow-origin': '*',
  })
  response.end(json)
}

server.listen(PORT, () => console.log(`SCOUT log collector on :${PORT}, writing to ${LOG_DIR}/`))
