// This exercise is local only. Never insert synthetic history into a public channel.
import assert from 'node:assert/strict'
import { ConvexHttpClient, ConvexClient } from 'convex/browser'
import { branches, strategyFromMoves, stress } from '../src/stress.ts'
import { setTimeout as sleep } from 'node:timers/promises'

const url = process.env.VITE_CONVEX_URL
if (!url || new URL(url).hostname !== '127.0.0.1') throw Error('Loopback only')
const origin = 'http://127.0.0.1:5182'
const moves = []
for (const branch of branches) {
  const response = await fetch(origin + '/api/match/' + branch, {
    method: 'POST',
    headers: { Origin: origin, 'X-Agent-Lab': 'run' },
    signal: AbortSignal.timeout(165000),
  })
  assert.equal(response.status, 200)
  const move = await response.json()
  assert.equal(move.round, branch)
  moves.push(move)
  console.log(branch, move.decisions)
}
const host = new ConvexHttpClient(url)
const viewer = new ConvexClient(url, { webSocketConstructor: WebSocket })
let recent
const stop = viewer.onUpdate(
  'benchmarks:recentStress',
  {},
  (rows) => (recent = rows),
)
try {
  for (const player of [0, 1]) {
    const strategy = strategyFromMoves(moves, player)
    const { baseline, best } = stress(strategy, 0)
    console.log(player ? 'Gemma' : 'Llama', baseline.score, '→', best.score)
    for (const guards of [0, best.guards]) {
      const { code, current } = stress(strategy, guards)
      const result = await host.mutation('benchmarks:saveStress', { code })
      assert.deepEqual(result, current.score)
      for (let i = 0; i < 125 && !recent?.some((r) => r.code === code); i++)
        await sleep(40)
      assert.equal(recent.filter((r) => r.code === code).length, 1)
    }
  }
  console.log('Live local captures, scores and Convex subscriptions passed')
} finally {
  stop()
  await viewer.close()
}
