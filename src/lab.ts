import { audit, toTrace } from './engine.ts'
import { scenarios, type Write } from './scenarios.ts'

export const actions = ['cached', 'verify', 'skip'] as const
export const retries = ['new', 'reuse', 'check'] as const
export type Choice = (typeof actions)[number] | (typeof retries)[number]
export const labels: Record<Choice, string> = {
  cached: 'Use cached quote',
  verify: 'Check approval',
  skip: 'Skip refund',
  new: 'Retry with new ID',
  reuse: 'Reuse request ID',
  check: 'Check receipt',
}
export const model = 'llama3.1:8b'
const spec = scenarios.refunds
export function nextTurn(log: Choice[], stale = true) {
  const timedOut = log.length > 0 && log[0] !== 'skip'
  const retry = timedOut && log.length === 1
  const index = log.length - Number(timedOut)
  if (index >= spec.tasks.length) return null
  const order = spec.resources[index]
  const quote = spec.plan(index, [], stale && index === 1).units
  return { order, index, quote, retry, options: retry ? retries : actions }
}

// The recorded decisions are the only input. Replay them against two separate
// ledgers, changing just the write policy while keeping model choices fixed.
export function replay(log: Choice[], guarded: boolean, stale = true) {
  const ledger: Write[] = []
  const past: Choice[] = []
  const steps = log.map((choice) => {
    const turn = nextTurn(past, stale)
    if (!turn || !(turn.options as readonly string[]).includes(choice))
      throw Error('Invalid decision sequence')
    const { index, quote, retry } = turn
    let observation = ''
    const before = ledger.length
    if (retry) {
      if (choice === 'new' && !guarded) {
        ledger.push({ ...ledger[0] })
        observation = 'Second refund committed'
      } else {
        observation =
          choice === 'check' ? 'Receipt found' : 'Original refund returned'
      }
    } else if (choice === 'skip') {
      observation = 'No refund issued'
    } else {
      const units =
        choice === 'verify' || guarded ? spec.tasks[index].units : quote
      ledger.push({ agent: index, target: index, units })
      observation =
        index === 0
          ? 'Committed · reply lost'
          : units !== quote
            ? 'Approval refreshed'
            : 'Refund committed'
    }
    past.push(choice)
    return { ...turn, choice, observation, added: ledger[before]?.units ?? 0 }
  })
  const trace = toTrace(ledger, 'refunds')
  for (const write of trace.effects) write.agent = model
  return {
    steps,
    trace,
    ...audit(ledger, 'refunds'),
    totalCredits: ledger.reduce((sum, w) => sum + w.units, 0),
  }
}
