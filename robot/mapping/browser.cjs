const { chromium } = require('playwright-core'),
  { spawn } = require('child_process'),
  assert = require('assert')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const children = []
function run(command, ...args) {
  const c = spawn(command, args, { stdio: 'inherit' })
  children.push(c)
  return c
}
const map = () =>
  run(
    'python',
    '-m',
    'robot.mapping.server',
    '--port',
    '19391',
    '--telemetry',
    'http://127.0.0.1:19390/telemetry',
    '--db',
    ':memory:',
  )
;(async () => {
  let browser, p
  try {
    run('python', 'ugv01/bridge/bridge.py', '--fake', '--port', '19390')
    let m = map()
    run(
      'app/frontend/node_modules/.bin/vite',
      'app/frontend',
      '--port',
      '15321',
      '--host',
      '127.0.0.1',
      '--strictPort',
    )
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    p = await browser.newPage({ viewport: { width: 1194, height: 834 } })
    p.setDefaultTimeout(6500)
    p.on('pageerror', console.error)
    await wait(1400)
    await p.goto(
      'http://127.0.0.1:15321/?source=scout&robot=ws://127.0.0.1:19390/ws&mapping=ws://127.0.0.1:19391/ws',
    )
    await p.getByText('START SCAN', { exact: true }).click()
    const image = p.locator('svg image').first()
    await image.waitFor()
    await p.getByText('Drive', { exact: true }).first().click()
    await wait(800)
    const marker = p.locator('svg path[opacity="0.35"]').first()
    const old = await marker.getAttribute('d')
    const b = await p
      .getByRole('application', { name: /Drive joystick/ })
      .boundingBox()
    await p.mouse.move(b.x + b.width / 2 + 23, b.y + 6)
    await p.mouse.down()
    await wait(1600)
    const feedback = () =>
      fetch('http://127.0.0.1:19390/telemetry').then((r) => r.json())
    const { pose, tracks } = await feedback()
    assert(pose[0] > 0.15)
    assert.equal(pose[2], 0)
    assert.equal(tracks[0], tracks[1])
    assert.notEqual(old, await marker.getAttribute('d'))
    m.kill()
    await p.getByText('Stale', { exact: true }).waitFor()
    assert(await image.isVisible())
    await p
      .getByText('STOP', { exact: true })
      .first()
      .evaluate((el) => el.click())
    await wait(350)
    assert.deepEqual((await feedback()).tracks, [0, 0])
    await p.mouse.up()
    m = map()
    await p.getByText('Live', { exact: true }).nth(1).waitFor()
    await image.waitFor()
    console.log('BROWSER PASS')
  } catch (e) {
    console.log(e.message, await p?.locator('body').innerText())
    process.exitCode = 1
  } finally {
    await browser?.close()
    children.forEach((c) => c.kill())
  }
})()
