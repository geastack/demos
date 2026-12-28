import test from 'node:test'
import assert from 'node:assert/strict'
import { checkCadence } from './test-cadence.mjs'

for (const rate of [25, 26]) {
  test('simulated gameplay at ' + rate + ' FPS returns to the launcher and closes USB', async () => {
    let us = 1000000
    let app = 'launcher'
    let closed = false
    let transferred = false
    let playing = false
    const device = {
      serial: {
        command() {
          const frames = Math.floor(us * rate / 1e6)
          return { us, frames, chunks: frames * 11 }
        }
      },
      close() { closed = true }
    }
    const api = {
      parseKeyValues: value => value,
      verifyFileTransfer(d, root) {
        assert.equal(app, 'neon')
        assert.equal(root, '/sdcard')
        transferred = true
      },
      geadev: {
        mem: () => ({ app, flush_depth: 2, flush_rows: 50 }),
        ping: () => ({ ip: '192.0.2.1' }),
        appsLaunch(d, id) { app = id },
        node: () => playing ? 'class=score-l id=1' : 'title',
        tap() { playing = true },
        back() { app = 'launcher' }
      }
    }
    const run = checkCadence(device, api, ms => { us += ms * 1000 })
    if (rate < 26) await assert.rejects(run, /Below 26 FPS/)
    else await run
    assert(playing && transferred && closed)
    assert.equal(app, 'launcher')
  })
}
