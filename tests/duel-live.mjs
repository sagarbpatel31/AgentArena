import assert from 'node:assert/strict'
import { ConvexHttpClient, ConvexClient } from 'convex/browser'
import { setTimeout as sleep } from 'node:timers/promises'
import { score } from '../src/duel.ts'

const url = process.env.VITE_CONVEX_URL
if (!url || new URL(url).hostname !== '127.0.0.1')
  throw Error('Use a local Convex backend')
const origin = 'http://127.0.0.1:5182'
const host = new ConvexHttpClient(url)
const viewer = new ConvexClient(url, { webSocketConstructor: WebSocket })
const control = crypto.randomUUID()
let id, unsubscribe, current
const moves = []
async function until(ok) {
  for (let n = 0; n < 150; n++) {
    if (ok()) return
    await sleep(40)
  }
  throw Error('No spectator update')
}
async function post(endpoint) {
  const result = await fetch(origin + '/api/' + endpoint, {
    method: 'POST',
    headers: { Origin: origin, 'X-Agent-Lab': 'run' },
    signal: AbortSignal.timeout(165000),
  })
  assert.equal(result.status, 200)
  return result
}
try {
  const events = (await (await post('refunds')).text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(events.at(-1).done, true)
  console.log(
    'Mastra tool calls',
    events.slice(0, -1).map((e) => e.choice),
  )
  id = await host.mutation('matches:create', {
    control,
    recorded: false,
    moves,
  })
  unsubscribe = viewer.onUpdate('matches:watch', { id }, (data) => {
    current = data
  })
  await until(() => current?.moves.length === 0)
  assert.ok(!JSON.stringify(current).includes(control))
  for (const round of ['timeout', 'stale', 'final']) {
    if (round === 'stale') {
      const token = crypto.randomUUID()
      await viewer.mutation('matches:vote', { id, token, stale: false })
      await until(() => current?.poll.fresh === 1)
      await viewer.mutation('matches:vote', { id, token, stale: true })
      await until(() => current?.poll.stale === 1 && current.poll.fresh === 0)
      assert.ok(!JSON.stringify(current).includes(token))
      assert.equal(
        await host.mutation('matches:lock', { id, control, fallback: false }),
        true,
      )
      await until(() => current?.poll.locked === true)
      console.log('Spectator changed vote and overrode host fallback')
    }
    const move = await (await post('match/' + round)).json()
    assert.equal(move.round, round)
    await host.mutation('matches:append', { id, control, move })
    moves.push(move)
    await until(() => current?.moves.length === moves.length)
    assert.deepEqual(current.raw, score(moves))
    assert.deepEqual(current.guarded, score(moves, true))
    console.log(
      round,
      move.decisions,
      current.raw.rows.map((r) => r.total),
    )
  }
  console.log('Head-to-head raw', current.raw, 'guarded', current.guarded)
  await host.mutation('matches:stop', { id, control })
  await until(() => current === null)
  id = undefined
  console.log('Live match passed')
} finally {
  unsubscribe?.()
  await viewer.close()
  if (id) await host.mutation('matches:stop', { id, control })
}
