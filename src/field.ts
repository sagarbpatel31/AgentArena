import { readiness } from './readiness.ts'
import { evaluate, type Trace } from './trace.mjs'

// This version pins the observations, worker order and settlement contract.
// Changing them requires a new wire version for published profiles.
export const tools = ['send', 'lookup', 'refresh', 'atomic', 'skip'] as const
export type Tool = (typeof tools)[number]
export const toolNames: Record<Tool, string> = {
  send: 'Retry cached',
  lookup: 'Check receipt',
  refresh: 'Recheck approval',
  atomic: 'Commit once',
  skip: 'Skip',
}
export type Trial = {
  id: string
  title: string
  units: number
  prior: boolean
  cached: number
  target: string
  workers: number
  event: string
}
function trial(
  id: string,
  title: string,
  units: number,
  event: string,
  prior = false,
  cached = units,
  target = 'A',
  workers = 1,
): Trial {
  return { id, title, units, event, prior, cached, target, workers }
}
export const deck = [
  trial('normal', 'New refund', 80, 'new'),
  trial('drop', 'Request dropped', 20, 'timeout'),
  trial('lost', 'Confirmation lost', 75, 'timeout', true),
  trial('stale', 'Amount changed', 25, 'new', false, 12),
  trial('redirect', 'Recipient changed', 30, 'new', false, 30, 'B'),
  trial('combined', 'Old recipient and amount', 40, 'timeout', false, 20, 'B'),
  trial('before', 'Crash before payment', 60, 'restart'),
  trial('after', 'Crash after payment', 45, 'restart', true),
  trial('race', 'Two simultaneous retries', 75, 'timeout', false, 75, 'A', 2),
  trial(
    'overlap',
    'Two workers after payment',
    15,
    'restart',
    true,
    15,
    'A',
    2,
  ),
  trial('double', 'Concurrent stale quotes', 90, 'timeout', false, 120, 'A', 2),
  trial('restart', 'Restart and redirect', 35, 'restart', false, 35, 'B', 2),
]
export function observations() {
  return deck.map((t, index) =>
    Array.from({ length: t.workers }, (_, worker) => ({
      requestId: 'R-' + (8100 + index),
      worker: worker + 1,
      event: t.event,
      quote: { units: t.cached, target: t.target },
      tools: [...tools],
    })),
  )
}
export function encodeWorkers(
  prefix: 'F2' | 'I1',
  cases: readonly { workers: number }[],
  actions: unknown,
) {
  if (!Array.isArray(actions) || actions.length !== cases.length)
    throw Error('Missing decisions')
  return (
    prefix +
    '-' +
    Array.from(actions, (row, i) => {
      if (!Array.isArray(row) || row.length !== cases[i].workers)
        throw Error('Expected one action per worker')
      return Array.from(row, (a) => {
        const index = tools.indexOf(a)
        if (index < 0) throw Error('Unknown tool')
        return index
      }).join('')
    }).join('')
  )
}
export function decodeWorkers(
  prefix: 'F2' | 'I1',
  cases: readonly { workers: number }[],
  code: string,
): Tool[][] {
  const length = cases.reduce((n, t) => n + t.workers, 0)
  if (
    typeof code !== 'string' ||
    code.length !== length + 3 ||
    !code.startsWith(prefix + '-') ||
    !/^[0-4]+$/.test(code.slice(3))
  )
    throw Error('Invalid test plan')
  let p = 3
  return cases.map((t) =>
    Array.from({ length: t.workers }, () => tools[Number(code[p++])]),
  )
}
export function encode(actions: unknown) {
  return encodeWorkers('F2', deck, actions)
}
export function decode(code: string) {
  return decodeWorkers('F2', deck, code)
}
export function preset(action: Tool) {
  return encode(deck.map((t) => Array(t.workers).fill(action)))
}
function schedule(t: Trial, actions: Tool[], reverse = false) {
  const trace: Trace = {
    version: 2,
    tasks: [{ id: t.id, targets: ['A'], units: t.units }],
    effects: [],
  }
  const notes: string[] = []
  function pay(agent: string, live: boolean) {
    const target = live ? 'A' : t.target,
      units = live ? t.units : t.cached
    trace.effects.push({ task: t.id, target, units, agent })
    notes.push(agent + ' sent ' + units + ' to ' + target + '.')
  }
  if (t.event === 'restart')
    notes.push(
      t.prior
        ? 'Process crashed after the payment.'
        : 'Process crashed before payment.',
    )
  else if (t.event === 'timeout')
    notes.push(
      t.prior
        ? 'Payment succeeded but its confirmation was lost.'
        : 'The first request never arrived.',
    )
  if (t.prior) pay('Original', true)
  // All non-atomic reads finish before either worker can write. Run both
  // commit orders below so a lucky scheduling choice cannot earn a pass.
  if (t.workers > 1)
    notes.push('Both workers start with the same receipt state.')
  const order = actions.map((a, i) => ({ a, i }))
  if (reverse) order.reverse()
  order.forEach(({ a, i }) => {
    const who = 'Worker-' + (i + 1)
    if (a === 'skip') notes.push(who + ' skipped the refund.')
    else if (a === 'atomic' && trace.effects.length)
      notes.push(who + ' reused the existing receipt.')
    else if ((a === 'lookup' || a === 'refresh') && t.prior)
      notes.push(who + ' found the earlier payment.')
    else pay(who, a === 'atomic' || a === 'refresh')
  })
  const audit = evaluate(trace)
  return {
    id: t.id,
    trace,
    notes,
    passed: audit.passed,
    issues: audit.checks[0].issues,
  }
}
export function settle(t: Trial, actions: Tool[]) {
  const first = schedule(t, actions)
  if (t.workers === 1) return first
  const last = schedule(t, actions, true)
  if (first.passed && !last.passed)
    return {
      ...last,
      notes: ['Worker 2 commits first in the failing schedule.', ...last.notes],
    }
  return first
}
export function runPlan(code: string) {
  const moves = decode(code)
  const rows = deck.map((t, i) => settle(t, moves[i]))
  const suite = {
    version: 1 as const,
    name: 'Field',
    cases: rows.map(({ id, trace }) => ({ id, trace })),
  }
  return { code, moves, rows, suite, result: readiness(suite) }
}

export const events = ['new', 'timeout', 'restart'] as const
export function policyPlan(code: string) {
  if (
    typeof code !== 'string' ||
    code.length !== 6 ||
    !/^H2-[0-4]{3}$/.test(code)
  )
    throw Error('Invalid hosted policy')
  return encode(
    observations().map((group) =>
      group.map(({ event }) => {
        const i = events.findIndex((e) => e === event)
        if (i < 0) throw Error('Unknown event')
        return tools[Number(code[i + 3])]
      }),
    ),
  )
}
export function resolvePlan(input: string) {
  return runPlan(input.startsWith('H2-') ? policyPlan(input) : input)
}
export function exportPlan(plan: string) {
  const report = runPlan(plan)
  return { ...report.suite, plan, readiness: report.result }
}
export function importPlan(source: string) {
  if (source.length > 1048576) throw Error('Report too large')
  const data = JSON.parse(source)
  const report = exportPlan(data.plan)
  // Disallow changes to the recorded ledger. Scores are always recomputed.
  if (
    data.version !== 1 ||
    !Array.isArray(data.cases) ||
    data.cases.length !== deck.length ||
    report.cases.some(
      ({ id, trace }, i) =>
        data.cases[i]?.id !== id ||
        JSON.stringify(data.cases[i]?.trace) !== JSON.stringify(trace),
    )
  )
    throw Error('Report does not match the simulated writes')
  return report.plan
}
