import { playRound } from './duel.ts'
import { rounds, type Round } from '../../src/duel.ts'
const moves = []
for (const round of Object.keys(rounds) as Round[]) {
  const move = await playRound(round, AbortSignal.timeout(150000))
  console.error(move)
  moves.push(move)
}
console.log(JSON.stringify(moves, null, 2))
