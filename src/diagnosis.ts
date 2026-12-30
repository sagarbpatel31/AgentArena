import { evaluate, type Effect, type Trace } from './trace.mjs'

// Order is part of the report format. Rows refer to the original commit order.
export const guards = [
  {
    bit: 1,
    name: 'One write per task',
    text: 'Keep the first accepted action for each task. Ignore retries.',
  },
  {
    bit: 2,
    name: 'Approved amounts',
    text: 'Limit each write to the approved amount. Never increase it.',
  },
  {
    bit: 4,
    name: 'Allowed targets',
    text: 'Reject unknown tasks and targets outside the task’s allowed list.',
  },
  {
    bit: 8,
    name: 'Exclusive targets',
    text: 'Reserve each target for the first accepted write.',
  },
] as const
export const selected = (mask: number) =>
  guards.filter((g) => (mask & g.bit) !== 0)
const total = (effects: Effect[]) => effects.reduce((n, e) => n + e.units, 0)

export function replayPolicy(trace: Trace, mask: number) {
  if (!Number.isInteger(mask) || mask < 0 || mask >= 2 ** guards.length)
    throw Error('Invalid policy')
  const tasks = new Map(trace.tasks.map((t) => [t.id, t]))
  const seen = new Set<string>()
  const used = new Set<string>()
  const effects: Effect[] = []
  const changes: {
    position: number
    guard: number
    before: number
    after: number
  }[] = []
  trace.effects.forEach((e, i) => {
    const task = tasks.get(e.task)
    const block =
      mask & 4 && !task?.targets.includes(e.target)
        ? 4
        : mask & 1 && seen.has(e.task)
          ? 1
          : mask & 8 && used.has(e.target)
            ? 8
            : 0
    const units = block
      ? 0
      : mask & 2 && task && task.targets.includes(e.target)
        ? Math.min(e.units, task.units)
        : e.units
    if (units !== e.units)
      changes.push({
        position: i + 1,
        guard: block || 2,
        before: e.units,
        after: units,
      })
    if (!units) return
    seen.add(e.task)
    used.add(e.target)
    effects.push({ ...e, units })
  })
  const projected: Trace = { version: 2, tasks: trace.tasks, effects }
  const audit = evaluate(projected)
  const unplanned = total(audit.unexpected)
  // Account for each task separately. A missing write cannot cancel an overage.
  const excess = audit.checks.reduce(
    (sum, c, i) => sum + Math.max(0, total(c.writes) - trace.tasks[i].units),
    unplanned,
  )
  const missing = audit.checks.filter((c) => !c.writes.length).length
  const violations = audit.checks.reduce(
    (n, c) => n + c.issues.length,
    audit.unexpected.length,
  )
  const summary = {
    mask,
    guards: selected(mask).map((g) => g.name),
    passed: audit.passed,
    valid: audit.valid,
    total: audit.total,
    issued: total(effects),
    excess,
    missing,
    unexpected: audit.unexpected.length,
    violations,
    edits: changes.length,
  }
  return { summary, audit, projected, changes }
}
export type Outcome = ReturnType<typeof replayPolicy>
type Summary = Outcome['summary']
function rank(a: Summary, b: Summary) {
  return (
    b.valid - a.valid ||
    a.unexpected - b.unexpected ||
    a.excess - b.excess ||
    a.violations - b.violations ||
    a.guards.length - b.guards.length ||
    a.edits - b.edits ||
    a.mask - b.mask
  )
}
export function diagnose(trace: Trace) {
  const baseline = replayPolicy(trace, 0)
  const trials = Array.from({ length: 2 ** guards.length }, (_, mask) =>
    mask === 0 ? baseline.summary : replayPolicy(trace, mask).summary,
  ).sort(rank)
  const recommended = replayPolicy(trace, trials[0].mask)
  return { baseline, recommended, trials }
}

// Compare a subsequent observation only against the same expectations. Task
// order, agent names and ordering of allowed targets can legitimately differ.
export function compareRuns(before: Trace, after: Trace) {
  const targets = (values: string[]) =>
    JSON.stringify([...new Set(values)].sort())
  const tasks = new Map(after.tasks.map((t) => [t.id, t]))
  if (
    before.tasks.length !== after.tasks.length ||
    before.tasks.some((t) => {
      const next = tasks.get(t.id)
      return (
        !next ||
        next.units !== t.units ||
        targets(t.targets) !== targets(next.targets)
      )
    })
  )
    throw Error(
      'The expected tasks changed. Use the same task IDs, allowed targets and quantities for both runs.',
    )
  const next = replayPolicy({ ...before, effects: after.effects }, 0)
  const previous = evaluate(before)
  const fixed: string[] = [],
    regressed: string[] = [],
    unresolved: string[] = []
  previous.checks.forEach(({ task, issues }, i) => {
    const failed = next.audit.checks[i].issues.length > 0
    if (failed) (issues.length ? unresolved : regressed).push(task)
    else if (issues.length) fixed.push(task)
  })
  return { next, fixed, regressed, unresolved }
}
