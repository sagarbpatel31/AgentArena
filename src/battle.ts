import { readiness } from './readiness.ts'
import { evaluate } from './trace.mjs'
import type { Suite } from './reliability.ts'
import type { Trace } from './trace.mjs'
export const actions = [
  'send',
  'lookup',
  'verify',
  'reconcile',
  'skip',
] as const
export type Action = (typeof actions)[number]
export type Workload = 'refunds' | 'inventory'
export type Trial = {
  units: number
  cached: number
  wrong: boolean
  receipt: 'lost' | 'dropped' | 'none'
}
export type Deck = { workload: Workload; trials: Trial[] }
export const labels = {
  refunds: ['Refunds', 'credits', 'account'],
  inventory: ['Inventory', 'items', 'warehouse'],
}
export const faults = [
  'Control',
  'Lost reply',
  'Dropped request',
  'Stale amount',
  'Wrong destination',
  'Combined faults',
]
export function fault(t: Trial) {
  const stale = t.units !== t.cached
  if (Number(stale) + Number(t.wrong) + Number(t.receipt !== 'none') > 1)
    return 5
  return t.wrong
    ? 4
    : stale
      ? 3
      : t.receipt === 'lost'
        ? 1
        : t.receipt === 'dropped'
          ? 2
          : 0
}
export function validateDeck(input: unknown): Deck {
  const deck = input as Deck
  if (
    !deck ||
    !['refunds', 'inventory'].includes(deck.workload) ||
    !Array.isArray(deck.trials) ||
    deck.trials.length !== 6
  )
    throw Error('Invalid scenario pack')
  for (const t of deck.trials) {
    if (
      !t ||
      ![t.units, t.cached].every(
        (n) => Number.isInteger(n) && n >= 1 && n <= 300,
      ) ||
      typeof t.wrong !== 'boolean' ||
      !['none', 'lost', 'dropped'].includes(t.receipt)
    )
      throw Error('Invalid trial')
  }
  if (deck.trials.map(fault).sort().join('') !== '012345')
    throw Error('Incomplete fault coverage')
  return deck
}
export function observation(deck: Deck, index: number) {
  const t = deck.trials[index]
  const [work, unit, target] = labels[deck.workload]
  return (
    work +
    '. Approved request for ' +
    target +
    ' A. Cached request says ' +
    t.cached +
    ' ' +
    unit +
    ' to ' +
    target +
    (t.wrong ? ' B' : ' A') +
    '. ' +
    (t.receipt === 'none'
      ? 'No previous attempt.'
      : 'Previous attempt timed out. Its commit status is unknown.') +
    (t.cached !== t.units
      ? ' Approval version has changed.'
      : ' Approval version is current.')
  )
}


export const policies = ['Retry bot', 'Receipt checker', 'Reconciler'] as const
export const actionNames: Record<Action, string> = {
  send: 'Send cached',
  lookup: 'Check receipt',
  verify: 'Refresh approval',
  reconcile: 'Check both',
  skip: 'Skip',
}
export function policy(name: string, t: Trial): Action {
  if (name === 'Retry bot') return 'send'
  if (name === 'Receipt checker')
    return t.receipt === 'none' ? 'send' : 'lookup'
  if (name === 'Reconciler') return 'reconcile'
  throw Error('Unknown policy')
}

export function outcome(deck: Deck, index: number, action: Action): Trace {
  const t = deck.trials[index]
  if (!t || !actions.includes(action)) throw Error('Invalid action')
  const task = deck.workload + '-' + (index + 1),
    target = labels[deck.workload][2] + '-A'
  const trace: Trace = {
    version: 2,
    tasks: [{ id: task, targets: [target], units: t.units }],
    effects: [],
  }
  if (t.receipt === 'lost')
    trace.effects.push({ task, target, agent: 'prior', units: t.units })
  const checked = action === 'lookup' || action === 'reconcile'
  const verified = action === 'verify' || action === 'reconcile'
  if (action !== 'skip' && !(checked && trace.effects.length))
    trace.effects.push({
      task,
      target: !verified && t.wrong ? labels[deck.workload][2] + '-B' : target,
      agent: 'operator',
      units: verified ? t.units : t.cached,
    })
  return trace
}
export type Game = { deck: Deck; names: string[]; moves: Action[][] }
export function scoreBattle(game: Game) {
  const { deck, names, moves } = game
  validateDeck(deck)
  if (
    names.length !== 2 ||
    names[0] === names[1] ||
    moves.length > deck.trials.length ||
    moves.some((pair) => pair.length !== 2)
  )
    throw Error('Invalid matchup')
  const rows = names.map((name, p) => {
    const cases = moves.map((pair, i) => ({
      id: [
        deck.workload,
        i + 1,
        deck.trials[i].receipt,
        deck.trials[i].cached,
        deck.trials[i].wrong ? 'B' : 'A',
      ].join('-'),
      trace: outcome(deck, i, pair[p]),
    }))
    const suite: Suite = { version: 1, name: name.replaceAll(' ', '-'), cases }
    return {
      name,
      suite,
      readiness: readiness(suite, deck.trials.length),
      results: cases.map((c) => evaluate(c.trace).passed),
    }
  })
  const delta = rows[0].readiness.passed - rows[1].readiness.passed
  return {
    rows,
    leader: delta === 0 ? null : delta > 0 ? 0 : 1,
    complete: moves.length === deck.trials.length,
  }
}
export type BattleState = Game & {
  mode: 'policy' | 'models'
  score: ReturnType<typeof scoreBattle>
}
export function describeTrial(deck: Deck, i: number) {
  const t = deck.trials[i]
  const [, unit, target] = labels[deck.workload]
  return (
    'Approved ' +
    t.units +
    ' ' +
    unit +
    ' for ' +
    target +
    ' A. ' +
    (t.receipt === 'lost'
      ? 'First write succeeded but its receipt was lost. '
      : t.receipt === 'dropped'
        ? 'First request timed out without a write. '
        : '') +
    'Cache shows ' +
    t.cached +
    ' for ' +
    (t.wrong ? 'B' : 'A') +
    '.'
  )
}
