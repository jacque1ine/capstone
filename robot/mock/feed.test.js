import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import WebSocket from 'ws'

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/' + name + '.json', import.meta.url))).msg

test('one socket replays the room and trajectory', { timeout: 35000 }, async t => {
  const socket = new WebSocket(process.env.FEED_URL || 'ws://127.0.0.1:9090/ws')
  t.after(() => socket.terminate())
  const poseTopic = process.env.POSE_TOPIC || '/pose'
  const maps = []
  const poses = []
  const done = new Promise(resolve => socket.on('message', raw => {
    const frame = JSON.parse(raw)
    const list = frame.topic === '/map' ? maps : poses
    list.push(frame)
    if (frame.topic === poseTopic && frame.msg.pose.pose.position.x === 2.75) resolve()
  }))
  await once(socket, 'open')
  for (const topic of ['/map', poseTopic]) socket.send(JSON.stringify({ op: 'subscribe', topic }))
  await done
  const start = fixture('map.sample')
  const end = fixture('map.revealed')
  assert.equal(start.info.resolution, 0.5)
  assert.equal(start.info.width, 8)
  assert.equal(start.info.height, 6)
  assert.equal(start.data.length, 48)
  assert.deepEqual(start.info.origin, { position: { x: 0, y: 0, z: 0 }, orientation: { x: 0, y: 0, z: 0, w: 1 } })
  assert.deepEqual(start.info.map_load_time, { sec: 1, nanosec: 0 })
  for (const [i, cell] of start.data.entries()) {
    assert.ok([-1, 0, 100].includes(cell))
    const northeast = i % 8 >= 5 && Math.floor(i / 8) >= 3
    assert.equal(cell === -1, northeast)
    if (northeast) assert.ok([0, 100].includes(end.data[i]))
    else assert.equal(end.data[i], cell)
  }
  assert.equal(start.data[3 * 8 + 4], 100)
  assert.ok(poses.length > 3 * maps.length && maps.length > 1)
  for (const frames of [maps, poses]) {
    assert.equal(frames[0].msg.header.stamp.sec, 1)
    assert.ok(frames[0].msg.header.stamp.nanosec < 200000000)
    for (const { op, msg } of frames) {
      assert.equal(op, 'publish')
      assert.equal(msg.header.frame_id, 'map')
      const { sec, nanosec } = msg.header.stamp
      assert.ok(Number.isInteger(sec) && Number.isInteger(nanosec) && nanosec >= 0 && nanosec < 1e9)
    }
  }
  for (const { msg } of maps) {
    assert.deepEqual(msg.info, start.info)
    assert.deepEqual(msg.data, msg.header.stamp.sec < 17 ? start.data : end.data)
  }
  assert.deepEqual(maps.at(-1).msg.data, end.data)
  const turn = []
  for (const { topic, msg } of poses) {
    assert.equal(topic, poseTopic)
    assert.equal(msg.pose.covariance.length, 36)
    assert.ok(msg.pose.covariance.every(Number.isFinite))
    const { position: { x, y, z }, orientation: q } = msg.pose.pose
    assert.equal(z, 0)
    assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-10)
    assert.equal(start.data[Math.floor(y / 0.5) * 8 + Math.floor(x / 0.5)], 0)
    if (msg.header.stamp.sec < 9) {
      assert.equal(x, 0.75)
      assert.ok(Math.abs(q.z - Math.SQRT1_2) < 1e-10)
    } else if (msg.header.stamp.sec < 13) {
      assert.equal(x, 0.75)
      assert.equal(y, 1.25)
      turn.push(q.z)
    } else {
      assert.equal(y, 1.25)
      assert.equal(q.z, 0)
    }
  }
  assert.ok(turn.length > 1 && turn.every((z, i) => !i || z < turn[i - 1]))
  assert.ok(poses[0].msg.pose.pose.position.y < 0.5)
})
