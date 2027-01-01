import { generateDeck, decidePair } from './lab/battle.ts'
const packs = []
for (const workload of ['refunds', 'inventory']) {
  const deck = await generateDeck(workload, AbortSignal.timeout(90000))
  console.error(JSON.stringify(deck))
  const moves = []
  for (let i = 0; i < 6; i++) {
    const pair = await decidePair(deck, i, AbortSignal.timeout(120000))
    moves.push(pair)
    console.error(workload, i, pair)
  }
  packs.push({ deck, moves })
}
console.log(JSON.stringify(packs, null, 2))
