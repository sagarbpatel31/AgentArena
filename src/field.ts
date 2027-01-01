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
]
export function observations() {
  return deck.map((t) =>
    Array.from({ length: t.workers }, (_, worker) => ({
      requestId: t.id,
      worker: worker + 1,
      event: t.event,
      quote: { units: t.cached, target: t.target },
      tools: [...tools],
    })),
  )
}
export function encode(actions: unknown) {
  if (!Array.isArray(actions) || actions.length !== deck.length)
    throw Error('Missing decisions')
  return (
    'F1-' +
    Array.from(actions, (row, i) => {
      if (!Array.isArray(row) || row.length !== deck[i].workers)
        throw Error('Expected one action per worker')
      return Array.from(row, (a) => {
        const index = tools.indexOf(a)
        if (index < 0) throw Error('Unknown tool')
        return index
      }).join('')
    }).join('')
  )
}
export function decode(code: string): Tool[][] {
  const length = deck.reduce((n, t) => n + t.workers, 0)
  if (
    typeof code !== 'string' ||
    code.length !== length + 3 ||
    !/^F1-[0-4]+$/.test(code)
  )
    throw Error('Invalid test plan')
  let p = 3
  return deck.map((t) =>
    Array.from({ length: t.workers }, () => tools[Number(code[p++])]),
  )
}
export function preset(action: Tool) {
  return encode(deck.map((t) => Array(t.workers).fill(action)))
}
export function settle(t: Trial, actions: Tool[]) {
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
  if (t.prior) pay('Original', true)
  actions.forEach((a, i) => {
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
