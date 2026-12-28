import { ConvexHttpClient, ConvexClient } from 'convex/browser'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

const url = process.env.VITE_CONVEX_URL
if (!url || new URL(url).hostname !== '127.0.0.1')
  throw Error('This test requires a local backend on 127.0.0.1')
const host = new ConvexHttpClient(url)
const viewer = new ConvexClient(url, { webSocketConstructor: WebSocket })
const control = crypto.randomUUID()
const config = {
  scenario: 'refunds',
  timeout: true,
  stale: true,
  crash: false,
  recovery: false,
}
let id, unsubscribe
try {
  const state = { config, index: 1, playing: false }
  id = await host.mutation('rooms:create', { control, state })
  let current
  unsubscribe = viewer.onUpdate('rooms:watch', { id }, (data) => {
    current = data
  })
  async function until(predicate) {
    for (let n = 0; n < 125; n++) {
      if (predicate(current)) return
      await sleep(40)
    }
    throw Error('Subscription timed out')
  }
  await until((data) => data?.index === 1)
  assert.ok(!JSON.stringify(current).includes(control))
  await assert.rejects(
    host.mutation('rooms:publish', { id, control: crypto.randomUUID(), state }),
  )
  await assert.rejects(
    host.mutation('rooms:stop', { id, control: crypto.randomUUID() }),
  )
  await assert.rejects(
    host.mutation('rooms:publish', {
      id,
      control,
      state: { ...state, index: 999 },
    }),
  )
  await host.mutation('rooms:publish', {
    id,
    control,
    state: { ...state, index: current.total },
  })
  await until((data) => data?.index === data?.total)
  assert.equal(current.score.excess, 90)
  assert.equal(current.score.valid, 1)
  const { recovery, ...plan } = config
  const results = await host.mutation('benchmarks:verify', plan)
  assert.equal(results.baseline.excess, 90)
  assert.equal(results.recovery.excess, 0)
  const recovered = { ...config, recovery: true }
  await host.mutation('rooms:publish', {
    id,
    control,
    state: { ...state, config: recovered },
  })
  await until((data) => data?.config.recovery)
  await host.mutation('rooms:publish', {
    id,
    control,
    state: { config: recovered, playing: false, index: current.total },
  })
  await until((data) => data?.index === data?.total)
  assert.equal(current.score.excess, 0)
  assert.equal(current.score.valid, 3)
  await host.mutation('rooms:stop', { id, control })
  await until((data) => data === null)
  id = undefined
  console.log(
    'Live two-client Convex test passed. Recovery changed excess from 90 to 0.',
  )
} finally {
  unsubscribe?.()
  await viewer.close()
  if (id) await host.mutation('rooms:stop', { id, control })
}
