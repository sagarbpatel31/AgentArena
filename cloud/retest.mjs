import { readFileSync } from 'node:fs'
import { decidePair, prompts } from './lab/battle.ts'
import { scoreBattle } from '../src/battle.ts'
import { players } from '../src/duel.ts'
import { compareRetest, decodeReview } from '../src/incident.ts'
const source = process.argv[2] || 'examples/refund-incident.json'
const game = source.includes('#review=')
  ? decodeReview(source.split('#review=')[1])
  : JSON.parse(readFileSync(source, 'utf8'))
if (
  !scoreBattle(game).complete ||
  game.names.some((name, i) => name !== players[i])
)
  throw Error('Provide a complete two-model battle capture.')
const moves = []
for (let i = 0; i < game.deck.trials.length; i++) {
  const pair = await decidePair(
    game.deck,
    i,
    AbortSignal.timeout(120000),
    'revised',
  )
  moves.push(pair)
  console.error('Round', i + 1, pair)
}
const candidate = { ...game, moves }
const comparisons = compareRetest(game, moves)
const next = scoreBattle(candidate)
for (const [i, row] of next.rows.entries()) {
  const comparison = comparisons[i]
  console.error(
    row.name,
    comparison.baseline.passed,
    '→',
    comparison.candidate.passed,
    'regressed cases',
    comparison.regressions,
  )
}
console.log(
  JSON.stringify(
    {
      prompts,
      deck: game.deck,
      names: game.names,
      baseline: game.moves,
      retest: moves,
    },
    null,
    2,
  ),
)
