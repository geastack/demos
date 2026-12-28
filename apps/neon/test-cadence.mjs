// One hardware run from the launcher with Neon Drift installed, a writable SD card and Wi-Fi connected.
// node apps/neon/test-cadence.mjs amoled
import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

export async function checkCadence(device, { geadev, parseKeyValues, verifyFileTransfer }, delay = setTimeout) {
  const d = device.serial

  async function sample() {
    const values = parseKeyValues(await d.command('GEADEV CADENCE', ['GEADEV:CADENCE'], 2000))
    assert(values.us && values.frames && values.chunks, 'Missing firmware counters')
    return values
  }

  async function measure(label, ms, rows) {
    const a = await sample()
    await delay(ms)
    const b = await sample()
    const seconds = (b.us - a.us) / 1e6
    assert(seconds > 0 && seconds < ms / 1000 + 0.5, 'Restart or delayed USB response')
    const fps = ((b.frames - a.frames) >>> 0) / seconds
    // Active gameplay fills the screen. The last strip may be shorter.
    const screens = ((b.chunks - a.chunks) >>> 0) / Math.ceil(502 / rows) / seconds
    console.log(label, fps.toFixed(2), 'FPS,', screens.toFixed(2), 'full-screen transfers/s')
    return { fps, screens }
  }

  let launched = false
  let initial
  try {
    initial = parseKeyValues(await geadev.mem(d))
    assert(initial.app && initial.app !== 'neon', 'Start from the launcher')
    const { ip } = parseKeyValues(await geadev.ping(d))
    assert(ip && ip !== '0.0.0.0', 'Connect to Wi-Fi before testing')
    await geadev.appsLaunch(d, 'neon')
    launched = true
    await delay(4000)
    const neon = parseKeyValues(await geadev.mem(d))
    assert.equal(neon.app, 'neon')
    assert(Number(neon.flush_depth) >= 2 && Number(neon.flush_rows) > 0, 'Single-slot display fallback')
    assert.doesNotMatch(await geadev.node(d, 'title'), /none=1/)
    await verifyFileTransfer(d, '/sdcard', fileURLToPath(new URL('./LICENSE', import.meta.url)))
    await measure('Title', 6500, neon.flush_rows)
    await geadev.tap(d, 205, 300)
    await delay(230)
    // Untouched runs can hit a random obstacle roughly two seconds in.
    // Never count the score card as active play.
    const { fps, screens } = await measure('Gameplay', 1500, neon.flush_rows)
    assert.match(await geadev.node(d, 'score-l'), /class=score-l id=/)
    assert(fps >= 26 && screens >= 26, 'Below 26 FPS')
  } finally {
    try {
      if (launched && parseKeyValues(await geadev.mem(d)).app === 'neon') {
        await geadev.back(d)
        await delay(2000)
        const after = parseKeyValues(await geadev.mem(d))
        assert.equal(after.app, initial.app)
      }
    } finally {
      await device.close()
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const api = await import('@geastack/cli/device')
  const device = await api.openBoard(process.argv[2], 'esp32-s3-touch-amoled-2.06')
  await checkCadence(device, api)
}
