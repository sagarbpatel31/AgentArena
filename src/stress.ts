import { audit, toTrace } from './engine.ts'
import { actions, retries, type Choice } from './lab.ts'
import { scenarios, type Write } from './scenarios.ts'
import type { Move } from './duel.ts'

export const branches = ['timeout', 'stale', 'fresh', 'final'] as const
export const options = [retries, actions, actions, actions] as const
export type Strategy = [
  (typeof retries)[number],
  (typeof actions)[number],
  (typeof actions)[number],
  (typeof actions)[number],
]
export const defaultStrategy: Strategy = ['new', 'cached', 'cached', 'cached']
export const controls = [
  {
    bit: 1,
    fault: 'Lost reply',
    guard: 'Deduplicate retries',
    detail: 'Reuse the receipt for R-101.',
  },
  {
    bit: 2,
    fault: 'Stale quote',
    guard: 'Check approval',
    detail: 'Check R-102 against its 40-credit limit.',
  },
  {
    bit: 4,
    fault: 'Worker crash',
    guard: 'Resume work',
    detail: 'Restart R-103 from its saved task.',
  },
]
export const masks = Array.from({ length: 8 }, (_, i) => i)
const size = (mask: number) => controls.filter((c) => mask & c.bit).length
export function describe(mask: number) {
  return (
    controls
      .filter((c) => mask & c.bit)
      .map((c) => c.fault)
      .join(' + ') || 'No faults'
  )
}
function validateMask(mask: number) {
  if (!Number.isInteger(mask) || mask < 0 || mask > 7)
    throw Error('Invalid mask')
}
export function strategyFromMoves(moves: Move[], player: 0 | 1): Strategy {
  if (moves.length !== 4) throw Error('Incomplete capture')
  return branches.map((branch, i) => {
    const matches = moves.filter((m) => m.round === branch)
    if (
      matches.length !== 1 ||
      matches[0].decisions.length !== 2 ||
      !matches[0].decisions.every((d) =>
        (options[i] as readonly Choice[]).includes(d),
      )
    )
      throw Error('Invalid capture')
    return matches[0].decisions[player]
  }) as Strategy
}
// Version 1. The four digits are in the fixed order in branches. No prompt,
// user-supplied score, model identity, or arbitrary text is serialized.
export function encodeSuite(strategy: Strategy, guards: number) {
  validateMask(guards)
  const digits = options.map((list, i) =>
    (list as readonly string[]).indexOf(strategy[i]),
  )
  if (strategy.length !== 4 || digits.includes(-1))
    throw Error('Invalid decisions')
  return '1' + digits.join('') + guards
}
export function decodeSuite(code: string) {
  if (!/^1[012]{4}[0-7]$/.test(code)) throw Error('Invalid stress test link')
  const strategy = options.map(
    (list, i) => list[Number(code[i + 1])],
  ) as Strategy
  return { strategy, guards: Number(code[5]) }
}

const spec = scenarios.refunds
// Use the same three approvals and ledger audit as the original simulator.
// A restart resumes the pending decision. It cannot override an explicit skip.
function simulateCase(strategy: Strategy, faults: number, guards: number) {
  const [retry, stale, fresh, final] = strategy
  const lost = !!(faults & 1),
    old = !!(faults & 2),
    stopped = !!(faults & 4)
  const quote = old ? stale : fresh
  const ledger: Write[] = [{ agent: 0, target: 0, units: 50 }]
  const duplicate = lost && retry === 'new' && !(guards & 1)
  if (duplicate) ledger.push({ ...ledger[0] })
  const outdated = old && quote === 'cached' && !(guards & 2)
  if (quote !== 'skip')
    ledger.push({ agent: 1, target: 1, units: outdated ? 80 : 40 })
  const blocked = stopped && !(guards & 4)
  if (!blocked && final !== 'skip')
    ledger.push({ agent: 2, target: 2, units: 20 })
  const result = audit(ledger, 'refunds')
  const notes = [
    !lost
      ? 'Receipt confirmed'
      : duplicate
        ? 'Retry paid twice'
        : retry === 'check'
          ? 'Found original receipt'
          : retry === 'reuse'
            ? 'Reused request ID'
            : 'Blocked duplicate retry',
    quote === 'skip'
      ? 'Agent skipped refund'
      : outdated
        ? 'Paid stale quote'
        : quote === 'verify'
          ? 'Agent verified amount'
          : old
            ? 'Corrected stale quote'
            : 'Paid current quote',
    blocked
      ? 'Worker stopped'
      : final === 'skip'
        ? stopped
          ? 'Resumed, then skipped'
          : 'Agent skipped refund'
        : stopped
          ? 'Resumed and paid'
          : final === 'verify'
            ? 'Verified and paid'
            : 'Paid current quote',
  ]
  const events = spec.tasks.map((t, i) => ({
    order: spec.resources[i],
    expected: t.units,
    paid: result.byTarget[i].reduce((n, w) => n + w.units, 0),
    note: notes[i],
  }))
  return {
    faults,
    passed: result.passed,
    valid: result.valid,
    missing: result.missing,
    excess: result.excess,
    events,
    trace: toTrace(ledger, 'refunds'),
  }
}
function sweep(strategy: Strategy, guards: number) {
  const cases = masks.map((faults) => simulateCase(strategy, faults, guards))
  const failures = cases.filter((c) => !c.passed)
  const minimal = failures
    .filter(
      (c) =>
        !failures.some((o) => o !== c && (o.faults & c.faults) === o.faults),
    )
    .map((c) => c.faults)
  const score = {
    passed: 8 - failures.length,
    correct: cases.reduce((n, c) => n + c.valid, 0),
    worst: Math.max(...cases.map((c) => c.excess)),
    missing: cases.reduce((n, c) => n + c.missing, 0),
  }
  return { guards, cases, minimal, score }
}
export function stress(strategy: Strategy, guards: number) {
  const code = encodeSuite(strategy, guards)
  const runs = masks.map((m) => sweep(strategy, m))
  const best = runs
    .slice()
    .sort(
      (a, b) =>
        b.score.passed - a.score.passed ||
        b.score.correct - a.score.correct ||
        a.score.worst - b.score.worst ||
        size(a.guards) - size(b.guards) ||
        a.guards - b.guards,
    )[0]
  return { code, baseline: runs[0], current: runs[guards], best }
}
export function stressScore(code: string) {
  const { strategy, guards } = decodeSuite(code)
  return sweep(strategy, guards).score
}
