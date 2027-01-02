import { readFileSync, readdirSync } from 'node:fs'
import { parseCapture } from '../src/comparison.ts'
import { resolveWorkflow as resolvePlan } from '../src/workflows.ts'
// Public API only. This test never reads a deploy key or publishes scores.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { ConvexClient, ConvexHttpClient } from 'convex/browser'
import makeAgent from 'https-proxy-agent'
import WS from 'ws'
import { benchmark, simulate } from '../src/engine.ts'
import { scoreBattle } from '../src/battle.ts'
import { stressScore } from '../src/stress.ts'
import { readReplay, score } from '../src/duel.ts'
import { enableProxy } from './network.mjs'

const url = process.argv[2]
if (!/^https:\/\/[a-z0-9-]+\.convex\.cloud$/.test(url ?? ''))
  throw Error('Pass your demo deployment URL as the only argument')
enableProxy()
const site = url.replace(/\.cloud$/, '.site')
const home = await fetch(site, {
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
})
assert.equal(home.status, 200)
assert.match(home.headers.get('content-type') ?? '', /^text\/html/)
const html = await home.text()
assert.ok(html.includes(url) && html.includes('AgentArena'))
assert.ok(!html.includes('name="agent-lab" content="local"'))
console.log('Public site and frontend target verified')
const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY
const agent = proxy ? makeAgent(proxy) : undefined
class Socket extends WS {
  constructor(address) {
    super(address, { agent, handshakeTimeout: 18000 })
  }
}
const http = () =>
  new ConvexHttpClient(url, {
    logger: false,
    fetch: (url, init) =>
      fetch(url, { ...init, signal: AbortSignal.timeout(30000) }),
  })
const host = http()
for (const input of [
  'W1-011',
  'W1-222',
  'W1-333',
  resolvePlan('W1-011').code,
  'H2-011',
  'H2-222',
  'H2-333',
  resolvePlan('H2-011').code,
]) {
  assert.deepEqual(
    await host.query('profiles:test', { input }),
    resolvePlan(input),
  )
}
const recordings = new URL('../examples/providers/', import.meta.url)
for (const file of readdirSync(recordings).filter((f) => f.endsWith('.json'))) {
  const record = parseCapture(readFileSync(new URL(file, recordings), 'utf8'))
  for (const { code } of record.runs) {
    assert.ok(html.includes(code), 'Missing recording in deployed app')
    assert.deepEqual(
      await host.query('profiles:test', { input: code }),
      resolvePlan(code),
    )
  }
  console.log('Verified both workflows for', record.provider, record.model)
}
for (const category of [{}, { inventory: true }]) {
  const profiles = await host.query('profiles:board', category)
  assert.ok(profiles.length <= 10)
  for (const row of profiles) {
    const { report } = await host.query('profiles:read', { id: row.id })
    assert.equal(report.code.slice(0, 2), category.inventory ? 'I1' : 'F2')
    assert.deepEqual(report, resolvePlan(report.code))
    assert.equal(report.result.passed, row.passed)
  }
}
console.log('Hosted agent tests and published profiles verified')
const saved = await host.query('benchmarks:recentStress', {})
assert.ok(Array.isArray(saved) && saved.length <= 8)
for (const { code, saved: time, ...summary } of saved) {
  assert.ok(Number.isFinite(time))
  assert.deepEqual(summary, stressScore(code))
}
console.log('Stress history verified', saved.length, 'public setups')
const viewers = Array.from({ length: 8 }, http)
for (const scenario of ['airline', 'refunds']) {
  await Promise.all(
    viewers.map(async (client, i) => {
      const plan = {
        scenario,
        timeout: !!(i & 1),
        stale: !!(i & 2),
        crash: !!(i & 4),
      }
      const pair = await client.mutation('benchmarks:verify', plan)
      assert.deepEqual(pair, benchmark(plan))
      assert.equal(pair.recovery.valid, 3)
    }),
  )
  console.log(scenario, 'all 8 fault combinations verified')
}
const watcher = new ConvexClient(url, {
  webSocketConstructor: Socket,
  logger: false,
})
async function withRoom(kind, initial, check) {
  const control = crypto.randomUUID()
  const id = await host.mutation(kind + ':create', { control, ...initial })
  let current, failed
  const watch = watcher.onUpdate(
    kind + ':watch',
    { id },
    (data) => {
      current = data
    },
    (e) => {
      failed = e
    },
  )
  async function until(ok) {
    const end = Date.now() + 25000
    while (Date.now() < end) {
      if (failed) throw failed
      if (ok(current)) {
        assert.ok(!JSON.stringify(current).includes(control))
        return current
      }
      await sleep(50)
    }
    throw Error('WebSocket update timed out for ' + kind)
  }
  try {
    await until((data) => !!data)
    await check({ id, control }, until)
  } finally {
    try {
      await host.mutation(kind + ':stop', { id, control })
      await until((data) => data === null)
      console.log(kind, 'revocation verified')
    } finally {
      watch()
    }
  }
}
try {
  for (const rule of ['H2-233', 'W1-233']) {
    await withRoom('arenas', { rule }, async ({ id }, until) => {
      const inject = (index, client) =>
        client.mutation('arenas:inject', { id, index })
      const first = await Promise.all(viewers.slice(0, 2).map((v) => inject(0, v)))
      assert.equal(first.filter(Boolean).length, 1)
      await until((data) => data?.rounds.length === 1)
      await Promise.all(viewers.slice(1).map((v, i) => inject(i + 1, v)))
      const final = await until((data) => data?.complete)
      assert.deepEqual(final.scores, [rule.startsWith('H') ? 5 : 4, 8])
      assert.deepEqual(await viewers[0].query('arenas:watch', { id }), final)
      console.log(rule, 'audience race, deduplication and synced scores verified')
    })
  }
  await withRoom(
    'battles',
    { workload: 'inventory', left: 'Retry bot', right: 'Reconciler' },
    async (room, until) => {
      const live = await until((row) => row?.moves.length > 0)
      assert.equal(live.mode, 'policy')
      assert.deepEqual(live.score, scoreBattle(live))
      const finished = await until((row) => row?.score.complete)
      assert.deepEqual(finished.score, scoreBattle(finished))
      assert.equal(finished.score.leader, 1)
      assert.equal(finished.score.rows[1].readiness.score, 100)
      console.log('Live inventory battle and readiness verified')
    },
  )
  const config = {
    scenario: 'refunds',
    timeout: true,
    stale: true,
    crash: false,
    recovery: false,
  }
  await withRoom(
    'rooms',
    { state: { config, index: 1, playing: false } },
    async (room, until) => {
      for (const recovery of [false, true]) {
        const plan = { ...config, recovery }
        const index = simulate(plan).length - 1
        await host.mutation('rooms:publish', {
          ...room,
          state: { config: plan, index, playing: false },
        })
        const data = await until(
          (row) => row?.index === index && row.config.recovery === recovery,
        )
        assert.equal(data.score.excess, recovery ? 0 : 90)
        assert.equal(data.score.valid, recovery ? 3 : 1)
      }
      console.log('Simulator baseline and recovery updates verified')
    },
  )
  await withRoom(
    'matches',
    { recorded: true, moves: [] },
    async (room, until) => {
      const { id } = room
      const moves = readReplay('1s120000')
      const append = (move) =>
        host.mutation('matches:append', { ...room, move })
      await append(moves[0])
      await until((data) => data?.moves.length === 1)
      const tokens = viewers.map(() => crypto.randomUUID())
      const vote = (i, stale) =>
        viewers[i].mutation('matches:vote', { id, token: tokens[i], stale })
      await Promise.all(viewers.map((_, i) => vote(i, i < 4)))
      await until((data) => data?.poll.stale === 4 && data.poll.fresh === 4)
      await vote(4, true)
      const data = await until(
        (row) => row?.poll.stale === 5 && row.poll.fresh === 3,
      )
      for (const token of tokens)
        assert.ok(!JSON.stringify(data).includes(token))
      const locked = await host.mutation('matches:lock', {
        ...room,
        fallback: false,
      })
      assert.equal(locked, true)
      await until((data) => data?.poll.locked === true)
      await append(moves[1])
      await append(moves[2])
      const final = await until((row) => row?.moves.length === 3)
      for (const guarded of [false, true]) {
        const report = final[guarded ? 'guarded' : 'raw']
        assert.deepEqual(report, score(moves, guarded))
        for (const row of report.rows)
          assert.equal(row.total, guarded ? 110 : 150)
      }
      console.log(
        'Eight ballots, vote replacement, majority lock and replay scores verified',
      )
    },
  )
} finally {
  await watcher.close()
}
