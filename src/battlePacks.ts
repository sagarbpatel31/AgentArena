import packs from '../examples/battles.json'
import {
  scoreBattle,
  validateDeck,
  type Action,
  type Workload,
} from './battle.ts'
import { players } from './duel.ts'

export function recordedGame(workload: Workload) {
  const pack = packs.find((p) => p.deck.workload === workload)
  if (!pack) throw Error('Unknown workload')
  const game = {
    deck: validateDeck(pack.deck),
    moves: pack.moves as Action[][],
    names: [...players],
  }
  if (!scoreBattle(game).complete) throw Error('Incomplete capture')
  return game
}
