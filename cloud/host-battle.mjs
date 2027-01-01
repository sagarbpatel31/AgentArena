import { generateDeck, decidePair } from './lab/battle.ts'
import { operator } from './operator.mjs'
import {
  compareInterventions,
  encodeReview,
  guardNames,
} from '../src/incident.ts'
import { scoreBattle } from '../src/battle.ts'
import { players } from '../src/duel.ts'
import assert from 'node:assert/strict'

const [workload = 'refunds', flag] = process.argv.slice(2)
if (
  !['inventory', 'refunds'].includes(workload) ||
  (flag && flag !== '--check')
)
  throw Error('Use refunds or inventory and optionally --check')
const { admin, host, url, local } = operator()
const control = crypto.randomUUID()
const abort = new AbortController()
for (const name of ['SIGINT', 'SIGTERM'])
  process.once(name, () => abort.abort())
const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(600000)])
let room,
  complete = false
try {
  console.log('Generating six cases with Llama 3.1')
  const deck = await generateDeck(workload, signal)
  signal.throwIfAborted()
  const id = await admin.mutation('battles:begin', { control, deck })
  room = { id, control }
  if (!flag)
    console.log(
      'Watch live for 30 minutes',
      (local ? 'http://127.0.0.1:5182/' : url.replace('.cloud', '.site/')) +
        '#battle=' +
        id,
    )
  const moves = []
  for (let index = 0; index < deck.trials.length; index++) {
    const pair = await decidePair(deck, index, signal)
    signal.throwIfAborted()
    await admin.mutation('battles:append', { ...room, index, pair })
    moves.push(pair)
    const view = await host.query('battles:watch', { id })
    assert.deepEqual(
      view.score,
      scoreBattle({ deck, names: [...players], moves }),
    )
    console.log(
      'Round',
      index + 1,
      pair,
      view.score.rows.map((r) => r.readiness.passed),
    )
  }
  complete = true
  console.log('Verified all six rounds against the Convex ledger.')
  const game = { deck, names: [...players], moves }
  const { trials, best } = compareInterventions(game)
  for (const [i, row] of trials[0].rows.entries()) {
    console.log(
      row.name + ' · ' + row.readiness.passed + '/6 · ' + row.readiness.status,
    )
    for (const round of row.rounds.filter((r) => !r.passed))
      console.log(
        '  ' +
          round.label +
          ' · approved ' +
          round.approved +
          ' · correct destination ' +
          round.paid +
          ' · other destination ' +
          round.diverted,
      )
    const result = trials[best[i]].rows[i]
    console.log(
      '  Best simulated replay · ' +
        guardNames[best[i]] +
        ' · ' +
        result.readiness.passed +
        '/6',
    )
  }
  if (!flag)
    console.log(
      'Replay after the room expires',
      (local ? 'http://127.0.0.1:5182/' : url.replace('.cloud', '.site/')) +
        '#review=' +
        encodeReview(game),
    )
} catch {
  console.error(
    'Battle interrupted. Check Ollama, model output and Convex connectivity.',
  )
  process.exitCode = 1
} finally {
  if (room && (!complete || flag)) {
    try {
      await host.mutation('battles:stop', room)
      assert.equal(await host.query('battles:watch', { id: room.id }), null)
      console.log('Closed room verified')
    } catch {
      console.error(
        'Cleanup could not be confirmed. The room expires after 30 minutes.',
      )
      process.exitCode = 1
    }
  }
}
