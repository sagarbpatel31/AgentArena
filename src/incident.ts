import {
  actionNames,
  actions,
  fault,
  faults,
  policies,
  scoreBattle,
  validateDeck,
  type Action,
  type Game,
  type Trial,
} from './battle.ts'
import { players } from './duel.ts'
import { report } from './reliability.ts'

export const guardNames = [
  'Original decisions',
  'Check receipts',
  'Refresh approvals',
  'Both safeguards',
]
export function protect(action: Action, mask: number): Action {
  if (
    !Number.isInteger(mask) ||
    mask < 0 ||
    mask > 3 ||
    !actions.includes(action)
  )
    throw Error('Invalid guard settings')
  if (action === 'skip') return action
  const receipts =
    (mask & 1) !== 0 || action === 'lookup' || action === 'reconcile'
  const approval =
    (mask & 2) !== 0 || action === 'verify' || action === 'reconcile'
  return receipts
    ? approval
      ? 'reconcile'
      : 'lookup'
    : approval
      ? 'verify'
      : 'send'
}

export function review(game: Game, mask = 0) {
  const original = scoreBattle(game)
  if (!original.complete) throw Error('Finish all six rounds first.')
  const moves = game.moves.map((pair) => pair.map((a) => protect(a, mask)))
  const adjusted = scoreBattle({ ...game, moves })
  const rows = adjusted.rows.map((row, p) => {
    const rounds = row.suite.cases.map(({ trace }, i) => {
      const task = trace.tasks[0]
      const paid = trace.effects
        .filter((e) => task.targets.includes(e.target))
        .reduce((n, e) => n + e.units, 0)
      const diverted = trace.effects
        .filter((e) => !task.targets.includes(e.target))
        .reduce((n, e) => n + e.units, 0)
      return {
        label: faults[fault(game.deck.trials[i])],
        chosen: actionNames[game.moves[i][p]],
        applied: actionNames[moves[i][p]],
        approved: task.units,
        paid,
        diverted,
        excess: Math.max(0, paid - task.units),
        short: Math.max(0, task.units - paid),
        passed: row.results[i],
        writes: trace.effects,
      }
    })
    const sum = (key: 'excess' | 'short' | 'diverted') =>
      rounds.reduce((n, r) => n + r[key], 0)
    return {
      name: row.name,
      readiness: row.readiness,
      rounds,
      excess: sum('excess'),
      short: sum('short'),
      diverted: sum('diverted'),
    }
  })
  return { mask, rows }
}

export function compareInterventions(game: Game) {
  const trials = [0, 1, 2, 3].map((mask) => review(game, mask))
  const best = game.names.map(
    (_, p) =>
      trials.reduce((a, b) =>
        b.rows[p].readiness.passed > a.rows[p].readiness.passed ? b : a,
      ).mask,
  )
  return { trials, best }
}

export function compareRetest(game: Game, retest: Action[][]) {
  const original = scoreBattle(game),
    next = scoreBattle({ ...game, moves: retest })
  if (!next.complete || !original.complete) throw Error('Incomplete retest')
  return next.rows.map((row, p) =>
    report(original.rows[p].suite, {
      ...row.suite,
      name: row.suite.name + '-retest',
    }),
  )
}

// Share fixed, synthetic inputs and choices only. No room IDs, controls, names or scores from the URL.
const identities = [...players, ...policies] as string[]
const receipts = ['none', 'lost', 'dropped'] as const
const alphabet = ['send', 'lookup', 'verify', 'reconcile', 'skip'] as const
export function encodeReview(game: Game) {
  if (
    !scoreBattle(game).complete ||
    !game.names.every((n) => identities.includes(n))
  )
    throw Error('Unsupported capture')
  const header =
    '1' +
    (game.deck.workload === 'refunds' ? 'r' : 'i') +
    game.names.map((n) => identities.indexOf(n)).join('')
  return [
    header,
    ...game.deck.trials.map((t, i) =>
      [
        t.units,
        t.cached,
        receipts.indexOf(t.receipt),
        Number(t.wrong),
        ...game.moves[i].map((m) => alphabet.indexOf(m)),
      ].join('-'),
    ),
  ].join('.')
}
export function decodeReview(code: string): Game {
  if (
    code.length > 120 ||
    !/^1[ri][0-4]{2}(?:\.[1-9]\d{0,2}-[1-9]\d{0,2}-[012]-[01]-[0-4]-[0-4]){6}$/.test(
      code,
    )
  )
    throw Error('Invalid replay')
  const [header, ...rows] = code.split('.')
  const trials: Trial[] = [],
    moves: Action[][] = []
  for (const row of rows) {
    const [units, cached, receipt, wrong, a, b] = row.split('-').map(Number)
    trials.push({ units, cached, receipt: receipts[receipt], wrong: !!wrong })
    moves.push([alphabet[a], alphabet[b]])
  }
  const game = {
    names: header
      .slice(2)
      .split('')
      .map((n) => identities[Number(n)]),
    moves,
    deck: validateDeck({
      workload: header[1] === 'r' ? 'refunds' : 'inventory',
      trials,
    }),
  }
  if (encodeReview(game) !== code) throw Error('Invalid replay')
  return game
}
