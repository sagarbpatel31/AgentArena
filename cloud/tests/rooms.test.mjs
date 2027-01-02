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
  arenas: await load('arenas'),
  profiles: await load('profiles'),
  battles: await load('battles'),
  rooms: await load('rooms'),
  site: await load('site'),
  http: await load('http'),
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

test('match scores are host-controlled, append-only and expire after an hour', async () => {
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
  await assert.rejects(append(stale), /Lock/)
  await db.mutation(api.matches.lock, { id, control, fallback: true })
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

const first = { round: 'timeout', decisions: ['reuse', 'new'] }
const second = { round: 'fresh', decisions: ['cached', 'verify'] }
const last = { round: 'final', decisions: ['cached', 'cached'] }
async function start(db, moves = [first], recorded = false) {
  const control = crypto.randomUUID()
  const id = await db.mutation(api.matches.create, { moves, control, recorded })
  return {
    read: () => db.query(api.matches.watch, { id }),
    vote: (stale, token = crypto.randomUUID()) =>
      db.mutation(api.matches.vote, { id, token, stale }),
    lock: (fallback, key = control) =>
      db.mutation(api.matches.lock, { id, control: key, fallback }),
    append: (move) => db.mutation(api.matches.append, { id, control, move }),
    publish: (key = control) =>
      db.mutation(api.matches.publish, { id, control: key }),
    stop: () => db.mutation(api.matches.stop, { id, control }),
  }
}
test('votes can change before lock, majority survives retries and secrets stay private', async () => {
  const db = createTest()
  const m = await start(db, [])
  await assert.rejects(m.vote(true), /closed/)
  await assert.rejects(m.lock(true), /closed/)
  await m.append(first)
  await assert.rejects(m.vote(false, 'short'), /Invalid ballot/)
  const token = crypto.randomUUID()
  await m.vote(true, token)
  await m.vote(false, token)
  await m.vote(false, token)
  assert.deepEqual((await m.read()).poll, { stale: 0, fresh: 1, locked: null })
  assert.ok(!JSON.stringify(await m.read()).includes(token))
  await assert.rejects(m.lock(false, crypto.randomUUID()), /unavailable/)
  assert.equal(await m.lock(true), false)
  assert.equal(await m.lock(true), false)
  await assert.rejects(m.vote(true), /closed/)
  await assert.rejects(m.append({ ...second, round: 'stale' }), /Lock/)
  await m.append(second)
  assert.equal((await m.read()).poll.locked, false)
  await m.stop()
  await assert.rejects(m.vote(false), /unavailable/)
})
test('bounded ballots allow replacements and ties use the host setting', async () => {
  const m = await start(createTest())
  const token = crypto.randomUUID()
  await m.vote(true, token)
  for (let i = 1; i < 64; i++) await m.vote(i % 2 === 0)
  await assert.rejects(m.vote(true), /full/)
  await m.vote(false, token)
  await m.vote(true, token)
  assert.equal(await m.lock(false), false)
  assert.equal(await m.lock(true), false)
  await m.stop()
})
test('standings deduplicate by source and path, survive expiry and reject unauthorized writes', async () => {
  const db = createTest()
  const list = (recorded = false) =>
    db.query(api.matches.rankings, { recorded })
  const m = await start(db)
  await assert.rejects(m.publish(), /Complete/)
  await m.lock(false)
  await m.append(second)
  await m.append(last)
  await assert.rejects(m.publish(crypto.randomUUID()), /unavailable/)
  assert.equal(await list(), null)
  const code = await m.publish()
  assert.equal(code, '1f100100')
  assert.equal(await m.publish(), code)
  const duplicate = await start(db, [first, second, last])
  await duplicate.publish()
  await duplicate.stop()
  assert.deepEqual(await list(), {
    count: 1,
    wins: [1, 0],
    correct: [3, 2],
    guarded: [3, 3],
    recent: [code],
  })
  assert.equal(await list(true), null)
  const recording = await start(db, [first, second, last], true)
  await recording.publish()
  await recording.stop()
  const other = await start(db, [first, { ...second, round: 'stale' }, last])
  await other.publish()
  await db.finishAllScheduledFunctions(() => mock.timers.tick(3600001))
  assert.equal(await m.read(), null)
  await assert.rejects(m.publish(), /unavailable/)
  assert.deepEqual(await list(), {
    count: 2,
    wins: [2, 0],
    correct: [5, 4],
    guarded: [6, 6],
    recent: ['1s100100', code],
  })
  assert.equal((await list(true)).count, 1)
})

test('room budget spans duels and simulators and resets next minute', async () => {
  const db = createTest()
  for (let i = 0; i < 30; i++) await (await start(db)).stop()
  const create = () =>
    db.mutation(api.rooms.create, { control: crypto.randomUUID(), state })
  await assert.rejects(create(), /limit reached/)
  mock.timers.tick(60000)
  await create()
  await db.finishAllScheduledFunctions(() => mock.timers.tick(3600001))
})

test('Convex serves only the active HTML release and replaces it atomically', async () => {
  const db = createTest()
  const page = () => db.fetch('/')
  assert.equal((await page()).status, 503)
  const store = (body, type = 'text/html') =>
    db.run((ctx) => ctx.storage.store(new Blob([body], { type })))
  const activate = (id) => db.mutation(api.site.activate, { id })
  const first = await store('<h1>first</h1>')
  await activate(first)
  await activate(first)
  await assert.rejects(
    activate(await store('oops', 'text/plain')),
    /Invalid site/,
  )
  assert.equal(await (await page()).text(), '<h1>first</h1>')
  await activate(await store('<h1>second</h1>'))
  const response = await page()
  assert.match(response.headers.get('content-type'), /^text\/html/)
  assert.equal(await response.text(), '<h1>second</h1>')
  assert.equal(await db.run((ctx) => ctx.storage.get(first)), null)
})

test('broadcast enforces a timed vote and archives only a complete operator match', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const channel = () => db.query(api.matches.channel, {})
  const begin = () => db.mutation(api.matches.beginBroadcast, { control })
  assert.deepEqual(await channel(), { active: null, latest: null })
  const { id, voteMs } = await begin()
  await assert.rejects(begin(), /already active/)
  assert.deepEqual(await channel(), { active: id, latest: null })
  const append = (move) =>
    db.mutation(api.matches.append, { id, control, move })
  const lock = () =>
    db.mutation(api.matches.lock, { id, control, fallback: true })
  const token = crypto.randomUUID()
  const vote = (stale) => db.mutation(api.matches.vote, { id, token, stale })
  await append(first)
  const view = () => db.query(api.matches.watch, { id })
  assert.equal((await view()).pollEndsAt, Date.now() + voteMs)
  mock.timers.tick(voteMs - 1)
  await assert.rejects(lock(), /still open/)
  await vote(false)
  const json = JSON.stringify([await view(), await channel()])
  for (const secret of [control, token]) assert.ok(!json.includes(secret))
  mock.timers.tick(1)
  await assert.rejects(vote(true), /closed/)
  assert.equal(await lock(), false)
  await assert.rejects(append({ ...second, round: 'stale' }), /matching quote/)
  await append(second)
  assert.equal((await channel()).latest, null)
  await append(last)
  const archived = await channel()
  assert.equal(archived.active, null)
  assert.equal(archived.latest.code, '1f100100')
  assert.equal(archived.latest.fresh, 1)
  assert.equal(archived.latest.stale, 0)
  assert.ok(!JSON.stringify(archived).includes(token))
  const next = await begin()
  await db.mutation(api.matches.stop, { id, control })
  assert.equal((await channel()).active, next.id)
  await db.mutation(api.matches.stop, { id: next.id, control })
  const other = await start(db, [first, second, last])
  await other.publish()
  assert.deepEqual(await channel(), archived)
  await other.stop()
  await begin()
  await db.finishAllScheduledFunctions(() => mock.timers.tick(3600001))
  assert.deepEqual(await channel(), archived)
})

test('empty broadcast polls use a stale quote and a cancelled run leaves no archive', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const { id, voteMs } = await db.mutation(api.matches.beginBroadcast, {
    control,
  })
  await db.mutation(api.matches.append, { id, control, move: first })
  mock.timers.tick(voteMs)
  assert.equal(
    await db.mutation(api.matches.lock, { id, control, fallback: false }),
    true,
  )
  await assert.rejects(
    db.mutation(api.matches.stop, { id, control: crypto.randomUUID() }),
    /unavailable/,
  )
  await db.mutation(api.matches.stop, { id, control })
  assert.deepEqual(await db.query(api.matches.channel, {}), {
    active: null,
    latest: null,
  })
  await db.finishAllScheduledFunctions(() => mock.timers.tick(600001))
})

test('stress history computes scores on the server, deduplicates and limits the public feed', async () => {
  const db = createTest()
  const save = (code) => db.mutation(api.benchmarks.saveStress, { code })
  const history = () => db.query(api.benchmarks.recentStress, {})
  await assert.rejects(save('100008'), /Invalid stress/)
  await assert.rejects(
    db.mutation(api.benchmarks.saveStress, { code: '100000', passed: 8 }),
  )
  assert.deepEqual(await history(), [])
  assert.deepEqual(await save('100000'), {
    passed: 1,
    correct: 12,
    missing: 4,
    worst: 90,
  })
  const first = await history()
  await save('100000')
  assert.deepEqual(await history(), first)
  assert.deepEqual(await save('100007'), {
    passed: 8,
    correct: 24,
    missing: 0,
    worst: 0,
  })
  for (let i = 0; i < 8; i++) await save('11000' + i)
  const recent = await history()
  assert.equal(recent.length, 8)
  assert.equal(recent[0].code, '110007')
  assert.deepEqual(Object.keys(recent[0]).sort(), [
    'code',
    'correct',
    'missing',
    'passed',
    'saved',
    'worst',
  ])
})

test('scheduled battles keep scores authoritative and links read-only', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const args = {
    control,
    workload: 'inventory',
    left: 'Retry bot',
    right: 'Reconciler',
  }
  await assert.rejects(
    db.mutation(api.battles.create, { ...args, right: args.left }),
    /different policies/,
  )
  const id = await db.mutation(api.battles.create, args)
  const read = () => db.query(api.battles.watch, { id })
  const view = await read()
  assert.equal(view.score.rows[0].readiness.score, null)
  assert.ok(!JSON.stringify(view).includes(control))
  await assert.rejects(
    db.mutation(api.battles.stop, { id, control: crypto.randomUUID() }),
    /Invalid control/,
  )
  await assert.rejects(
    db.mutation(api.battles.append, {
      id,
      control,
      index: 0,
      pair: ['send', 'send'],
    }),
    /Invalid model/,
  )
  await db.mutation(api.battles.tick, { id, index: 1 })
  assert.equal((await read()).moves.length, 0)
  for (let index = 0; index < 6; index++) {
    mock.timers.tick(1750)
    await db.finishInProgressScheduledFunctions()
    await db.mutation(api.battles.tick, { id, index })
    assert.equal((await read()).moves.length, index + 1)
  }
  const result = (await read()).score
  assert.equal(result.leader, 1)
  assert.deepEqual(
    result.rows.map((r) => r.readiness.score),
    [33, 100],
  )
  await db.mutation(api.battles.stop, { id, control })
  assert.equal(await read(), null)
})
test('model battle enforces ordered paired actions, preserves ties and expires', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const fixture = await db.mutation(api.battles.create, {
    control,
    workload: 'refunds',
    left: 'Retry bot',
    right: 'Reconciler',
  })
  const { deck } = await db.query(api.battles.watch, { id: fixture })
  await db.mutation(api.battles.stop, { id: fixture, control })
  await assert.rejects(
    db.mutation(api.battles.begin, { control, deck: { ...deck, trials: [] } }),
    /Invalid scenario/,
  )
  const id = await db.mutation(api.battles.begin, { control, deck })
  const send = (index, pair = ['reconcile', 'reconcile'], key = control) =>
    db.mutation(api.battles.append, { id, control: key, index, pair })
  await assert.rejects(send(0, ['send']), /Invalid model/)
  await assert.rejects(send(0, undefined, crypto.randomUUID()), /Invalid model/)
  await assert.rejects(send(1), /Invalid model/)
  for (let i = 0; i < 6; i++) await send(i)
  await assert.rejects(send(5), /Invalid model/)
  await assert.rejects(send(6), /Invalid model/)
  const result = await db.query(api.battles.watch, { id })
  assert.equal(result.mode, 'models')
  assert.equal(result.score.leader, null)
  assert.equal(result.score.rows[0].readiness.score, 100)
  await db.finishAllScheduledFunctions(() => mock.timers.tick(1800001))
  assert.equal(await db.query(api.battles.watch, { id }), null)
})

test('hosted profiles execute on the server, deduplicate equal plans and rank immutable scores', async () => {
  const db = createTest()
  const preview = await db.query(api.profiles.test, { input: 'H2-222' })
  assert.equal(preview.result.passed, 9)
  assert.deepEqual(await db.query(api.profiles.board, {}), [])
  const ids = await Promise.all(
    ['H2-222', preview.code, 'H2-222'].map((input) =>
      db.mutation(api.profiles.publish, { input }),
    ),
  )
  assert.equal(new Set(ids).size, 1)
  const read = await db.query(api.profiles.read, { id: ids[0] })
  assert.deepEqual(read.report, preview)
  await db.mutation(api.profiles.publish, { input: 'H2-333' })
  const scores = await db.query(api.profiles.board, {})
  assert.deepEqual(
    scores.map((s) => s.passed),
    [12, 9],
  )
  assert.deepEqual(Object.keys(scores[0]).sort(), ['id', 'passed', 'saved'])
  await assert.rejects(db.mutation(api.profiles.publish, { input: 'H2-555' }))
  await assert.rejects(
    db.mutation(api.profiles.publish, { input: 'H2-333', score: 0 }),
  )
  await assert.rejects(db.query(api.profiles.test, { input: 'F2-1234' }))
})
test('public storage budget is isolated, bounded and allows duplicates at capacity', async () => {
  const db = createTest()
  const save = (input) => db.mutation(api.profiles.publish, { input })
  const first = await save('H2-000')
  for (let i = 1; i < 20; i++)
    await save('H2-' + i.toString(5).padStart(3, '0'))
  await assert.rejects(save('H2-444'), /capacity/)
  assert.equal(await save('H2-000'), first)
  assert.equal((await db.query(api.profiles.board, {})).length, 10)
})
test('inventory and refund profiles share quota but have separate boards and ledgers', async () => {
  const db = createTest()
  const save = (input) => db.mutation(api.profiles.publish, { input })
  const refund = await save('H2-333')
  const inventory = await save('W1-222')
  const { report } = await db.query(api.profiles.read, { id: inventory })
  assert.equal(report.result.passed, 8)
  assert.equal(report.rows[8].state.East.held, 2)
  assert.equal(await save(report.code), inventory)
  assert.deepEqual(
    (await db.query(api.profiles.board, {})).map((r) => r.id),
    [refund],
  )
  assert.deepEqual(
    (await db.query(api.profiles.board, { inventory: true })).map((r) => r.id),
    [inventory],
  )
  await assert.rejects(save('W1-666'))
})

test('audience challenges are bounded, secret-free, scored and revocable', async () => {
  const db = createTest()
  const control = crypto.randomUUID()
  const create = (rule) => db.mutation(api.arenas.create, { rule, control })
  await assert.rejects(create('F2-333'), /Invalid arena/)
  const id = await create('H2-233')
  const watch = () => db.query(api.arenas.watch, { id })
  const inject = (index) => db.mutation(api.arenas.inject, { id, index })
  for (const i of [-1, 8, 1.5]) await assert.rejects(inject(i), /Invalid challenge/)
  assert.equal(await inject(3), true)
  assert.equal(await inject(3), false)
  assert.deepEqual((await watch()).scores, [0, 1])
  await assert.rejects(db.mutation(api.arenas.stop, { id, control: crypto.randomUUID() }), /Invalid host/)
  for (const i of [0, 1, 2, 4, 5, 6, 7]) await inject(i)
  const final = await watch()
  assert.deepEqual(final.rounds, [3, 0, 1, 2, 4, 5, 6, 7])
  assert.deepEqual(final.scores, [5, 8])
  assert.ok(final.complete && !JSON.stringify(final).includes(control))
  assert.equal(await inject(7), false)
  await db.mutation(api.arenas.stop, { id, control })
  assert.equal(await watch(), null)
  await assert.rejects(inject(0), /Arena closed/)
  const other = await create('W1-233')
  await db.finishAllScheduledFunctions(() => mock.timers.tick(1800001))
  assert.equal(await db.query(api.arenas.watch, { id: other }), null)
})
