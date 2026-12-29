import { test, after, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { defineTestApp } from 'convex-test'

// Load the same extensionless TS imports as the Convex bundler without a deployment.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const load = (name) => vite.ssrLoadModule('/cloud/convex/' + name + '.ts')
const { api, createTest } = defineTestApp({
  schema: (await load('schema')).default,
}).defineModules({
  rooms: await load('rooms'),
  matches: await load('matches'),
  benchmarks: await load('benchmarks'),
})
// Install one clock for this file before Convex wraps Date for transactions.
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
after(() => mock.timers.reset())
const config = {
  scenario: 'refunds',
  timeout: true,
  stale: true,
  crash: false,
  recovery: false,
}
const state = { config, index: 1, playing: false }
test('room controls, score recomputation, stop and scheduled expiry', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const create = () => db.mutation(api.rooms.create, { control, state })
  const id = await create()
  const read = () => db.query(api.rooms.watch, { id })
  const publish = (index, key = control, cfg = config) =>
    db.mutation(api.rooms.publish, {
      id,
      control: key,
      state: { ...state, config: cfg, index },
    })
  const initial = await read()
  assert.equal(initial.index, 1)
  assert.ok(!JSON.stringify(initial).includes(control))
  await assert.rejects(publish(2, crypto.randomUUID()), /Room unavailable/)
  await assert.rejects(
    db.mutation(api.rooms.stop, { control: crypto.randomUUID(), id }),
    /Room unavailable/,
  )
  for (const bad of [0, -1, 2.5, initial.total + 1])
    await assert.rejects(publish(bad), /Invalid event/)
  assert.equal((await read()).index, 1)
  await publish(initial.total)
  assert.equal((await read()).score.excess, 90)
  const fixed = { ...config, recovery: true }
  await publish(1, control, fixed)
  await publish((await read()).total, control, fixed)
  assert.equal((await read()).score.valid, 3)
  assert.equal((await read()).score.excess, 0)
  await db.mutation(api.rooms.stop, { control, id })
  assert.equal(await read(), null)
  const other = await create()
  mock.timers.tick(3599999)
  assert.ok(await db.query(api.rooms.watch, { id: other }))
  await db.finishAllScheduledFunctions(() => mock.timers.tick(2))
  assert.equal(await db.query(api.rooms.watch, { id: other }), null)
})
test('all 16 Convex benchmark pairs are isolated and cached once', async () => {
  const db = createTest()
  for (const scenario of ['airline', 'refunds'])
    for (let mask = 0; mask < 8; mask++) {
      const plan = {
        scenario,
        timeout: !!(mask & 1),
        stale: !!(mask & 2),
        crash: !!(mask & 4),
      }
      const verify = () => db.mutation(api.benchmarks.verify, plan)
      const result = await verify()
      assert.deepEqual(await verify(), result)
      assert.equal(result.recovery.valid, 3)
      if (scenario === 'refunds')
        assert.equal(
          result.baseline.excess,
          (plan.timeout ? 50 : 0) + (plan.stale ? 40 : 0),
        )
    }
  assert.equal(
    (await db.run((ctx) => ctx.db.query('benchmarks').collect())).length,
    16,
  )
})

test('match links are read-only, append-only and expire after an hour', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const first = { round: 'timeout', decisions: ['reuse', 'new'] }
  const id = await db.mutation(api.matches.create, {
    control,
    recorded: false,
    moves: [first],
  })
  const read = () => db.query(api.matches.watch, { id })
  const append = (move, key = control) =>
    db.mutation(api.matches.append, { id, control: key, move })
  const stale = { round: 'stale', decisions: ['cached', 'verify'] }
  assert.ok(!JSON.stringify(await read()).includes(control))
  await assert.rejects(append(stale, crypto.randomUUID()), /unavailable/)
  await assert.rejects(
    db.mutation(api.matches.stop, { id, control: crypto.randomUUID() }),
    /unavailable/,
  )
  await assert.rejects(append(first), /Invalid round/)
  await append(stale)
  await assert.rejects(append(stale), /Invalid round/)
  await append({ round: 'final', decisions: ['cached', 'cached'] })
  const final = await read()
  assert.equal(final.raw.leader, 0)
  assert.equal(final.guarded.leader, null)
  assert.equal(final.guarded.rows[1].valid, 3)
  await assert.rejects(append(stale), /complete/)
  await db.finishAllScheduledFunctions(() => mock.timers.tick(3600001))
  assert.equal(await read(), null)
})
