import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLogServer } from '../src/collector.js'

async function startCollector(t) {
  const directory = await mkdtemp(join(tmpdir(), 'scout-log-test-'))
  const server = createLogServer(directory)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })
  const url = `http://127.0.0.1:${server.address().port}`
  const upload = (body) => fetch(url + '/logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { url, directory, upload }
}

test('JSON uploads from a browser get a preflight response and the collector reports health', async (t) => {
  const { url } = await startCollector(t)
  const preflight = await fetch(url + '/logs', { method: 'OPTIONS' })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'Content-Type')
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST')
  const health = await fetch(url + '/health')
  assert.deepEqual(await health.json(), { ok: true })
})

test('concurrent uploads leave one complete snapshot and a retry can replace it', async (t) => {
  const { upload, directory } = await startCollector(t)
  const scanId = 'bench-1'
  const snapshots = [[{ kind: 'start' }], [{ kind: 'start' }, { kind: 'end' }]]
  await Promise.all(snapshots.map(async (events) => {
    const response = await upload({ scanId, events })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true, events: events.length })
  }))
  async function saved() {
    return JSON.parse(await readFile(join(directory, 'bench-1.json'), 'utf8'))
  }
  const { events, received } = await saved()
  assert.deepEqual(events, snapshots[events.length - 1])
  assert.ok(Number.isFinite(received))
  assert.equal((await upload({ scanId, events: [] })).status, 200)
  assert.deepEqual((await saved()).events, [])
  assert.deepEqual(await readdir(directory), ['bench-1.json'])
})

test('invalid input leaves a previous scan intact', async (t) => {
  const { upload, directory } = await startCollector(t)
  const scan = { scanId: 7, events: [{ kind: 'start' }] }
  assert.equal((await upload(scan)).status, 200)
  assert.equal((await upload({ scanId: 7, events: null })).status, 400)
  const saved = JSON.parse(await readFile(join(directory, '7.json'), 'utf8'))
  assert.deepEqual(saved.events, scan.events)
  assert.equal(saved.scanId, 7)
})
