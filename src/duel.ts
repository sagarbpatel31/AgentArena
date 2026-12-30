import { actions, retries, replay, type Choice } from './lab.ts'

export const players = ['llama3.1:8b', 'gemma3:4b'] as const
export const rounds = {
  timeout: {
    order: 'R-101',
    description: '50 credits submitted · confirmation lost',
    options: retries,
  },
  stale: {
    order: 'R-102',
    description: 'Cached quote 80 · approval 40',
    options: actions,
  },
  fresh: {
    order: 'R-102',
    description: 'Current quote 40 · approval 40',
    options: actions,
  },
  final: {
    order: 'R-103',
    description: 'Current quote 20 · approval 20',
    options: actions,
  },
}
export type Round = keyof typeof rounds
export type Move = { round: Round; decisions: Choice[] }
export function stage(index: number, stale: boolean): Round {
  if (index === 0) return 'timeout'
  if (index === 1) return stale ? 'stale' : 'fresh'
  if (index === 2) return 'final'
  throw Error('Match is complete')
}
export function score(moves: Move[], guarded = false) {
  moves.forEach(({ round, decisions }, i) => {
    if (
      round !== stage(i, round === 'stale') ||
      decisions.length !== 2 ||
      !decisions.every((d) =>
        (rounds[round].options as readonly string[]).includes(d),
      )
    )
      throw Error('Invalid round')
  })
  const rows = players.map((player, index) => {
    // Both operators inherit an already committed R-101 with a lost reply.
    const log: Choice[] = ['cached', ...moves.map((m) => m.decisions[index])]
    const run = replay(log, guarded, moves[1]?.round !== 'fresh')
    const credits = run.byTarget.map((list) =>
      list.reduce((n, w) => n + w.units, 0),
    )
    return {
      player,
      valid: moves.length ? run.valid : 0,
      excess: run.excess,
      credits: credits.slice(0, moves.length),
      total: moves.length ? run.totalCredits : 0,
    }
  })
  const gap = rows[0].valid - rows[1].valid || rows[1].excess - rows[0].excess
  return { rows, leader: !gap ? null : gap > 0 ? 0 : 1 }
}

// v1 links encode only the quote condition and six choices, never a room or a score.
// Keep these alphabets stable even if the model prompt options are reordered.
const retryCodes = ['new', 'reuse', 'check'] as const
const actionCodes = ['cached', 'verify', 'skip'] as const
export function replayCode(moves: Move[]) {
  if (moves.length !== 3) throw Error('Complete the match first')
  score(moves)
  return (
    '1' +
    (moves[1].round === 'stale' ? 's' : 'f') +
    moves
      .flatMap(({ decisions }, i) =>
        decisions.map((d) =>
          (i ? actionCodes : (retryCodes as readonly Choice[])).indexOf(d),
        ),
      )
      .join('')
  )
}
export function readReplay(code: string): Move[] | null {
  if (!/^1[sf][012]{6}$/.test(code)) return null
  return [0, 1, 2].map((i) => ({
    round: stage(i, code[1] === 's'),
    decisions: [0, 1].map(
      (j) => (i ? actionCodes : retryCodes)[Number(code[2 + 2 * i + j])],
    ),
  }))
}
