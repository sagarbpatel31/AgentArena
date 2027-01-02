import { inspect, rules, type Inspection } from './breaker.ts'
import { tools } from './field.ts'

export type Proposal = {
  rule: string
  model: string
  explanation: string
  repair: string
}
export function suggest(before: Inspection, proposal?: Proposal) {
  const broken = new Set(
    [...before.baseline, ...before.faults]
      .filter((r) => !r.passed)
      .map((r) => r.event),
  )
  const candidate = (action: string) => {
    const digit = tools.findIndex((tool) => tool === action)
    if (digit === -1) throw Error('Invalid action')
    return inspect(
      before.rule.slice(0, 3) +
        before.decisions
          .map(({ event }, i) =>
            broken.has(event) ? digit : before.rule[i + 3],
          )
          .join(''),
    )
  }
  // Events are independent. Preserve every passing rule and verify the
  // complete result, including cases unrelated to the first counterexample.
  const valid =
    proposal?.rule === before.rule &&
    proposal.explanation.trim().length > 0 &&
    proposal.explanation.length <= 480 &&
    !/[<>]/.test(proposal.explanation) &&
    ['lookup', 'refresh', 'atomic'].includes(proposal.repair)
  const attempt = valid && !before.passed ? candidate(proposal.repair) : null
  const after = attempt?.passed
    ? attempt
    : before.passed
      ? before
      : candidate('atomic')
  if (!after.passed) throw Error('No verified repair')
  const changes = after.decisions.flatMap((d, i) =>
    d.action === before.decisions[i].action
      ? []
      : [{ event: d.event, from: before.decisions[i].label, to: d.label }],
  )
  return {
    after,
    changes,
    attempt: attempt?.rule ?? null,
    source: before.passed
      ? 'unchanged'
      : attempt?.passed
        ? 'model'
        : 'simulator',
    explanation: before.passed
      ? 'All 20 tests passed. No change needed.'
      : attempt?.passed && proposal
        ? proposal.explanation
        : 'Read the latest request and record it once in a single transaction. Concurrent workers must reuse the same request ID.',
  }
}
export function adapter(rule: string) {
  const actions = Object.fromEntries(
    rules(rule).map(({ event, action }) => [event, action]),
  )
  return (
    'const policy = ' +
    JSON.stringify(actions, null, 2) +
    '\nexport default function decide({ event, requestId }) {\n  return requestId && Object.hasOwn(policy, event) ? policy[event] : "skip"\n}\n'
  )
}
