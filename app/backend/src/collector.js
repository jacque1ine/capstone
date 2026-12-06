import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'

const MAX_LOG_BYTES = 32 * 1024 * 1024
const SAFE_ID = /^[A-Za-z0-9._-]{1,120}$/

class InvalidLog extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

async function readLog(request) {
  const chunks = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > MAX_LOG_BYTES) {
      request.resume()
      throw new InvalidLog('log too large', 413)
    }
    chunks.push(chunk)
  }

  let log
  try {
    log = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new InvalidLog('invalid JSON')
  }
  const { scanId, events } = log ?? {}
  if (!['number', 'string'].includes(typeof scanId) || !SAFE_ID.test(String(scanId))) {
    throw new InvalidLog('scanId missing or not a safe filename')
  }
  if (!Array.isArray(events)) throw new InvalidLog('events must be an array')
  return { scanId, events }
}

async function saveLog(directory, { scanId, events }) {
  await mkdir(directory, { recursive: true })
  const file = join(directory, `${scanId}.json`)
  const temporary = join(directory, `.${randomUUID()}.tmp`)
  try {
    await writeFile(temporary, JSON.stringify({ scanId, received: Date.now(), events }, null, 2))
    await rename(temporary, file)
  } finally {
    await rm(temporary, { force: true })
  }
  console.log(`${events.length} events → ${file}`)
}

export function createLogServer(directory) {
  return createServer(async (request, response) => {
    response.setHeader('access-control-allow-origin', '*')
    if (request.method === 'GET' && request.url === '/health') {
      return send(response, 200, { ok: true })
    }
    if (request.url === '/logs' && request.method === 'OPTIONS') {
      response.writeHead(204, {
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'Content-Type',
      })
      return response.end()
    }
    if (request.method !== 'POST' || request.url !== '/logs') {
      return send(response, 404, { error: 'not found' })
    }
    try {
      const log = await readLog(request)
      await saveLog(directory, log)
      return send(response, 200, { ok: true, events: log.events.length })
    } catch (error) {
      if (error instanceof InvalidLog) return send(response, error.status, { error: error.message })
      console.error('Could not collect log', error)
      return send(response, 500, { error: 'could not save log' })
    }
  })
}

function send(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}
