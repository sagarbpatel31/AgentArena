import { readiness } from './readiness.ts'
import { compareRuns } from './diagnosis.ts'
import {
  evaluate,
  limit,
  parseTrace,
  type Effect,
  type Trace,
} from './trace.mjs'

export type Suite = {
  version: 1
  name: string
  cases: { id: string; trace: Trace }[]
}
const identifier = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,63}$/.test(value)

// Never accept client-provided scores. A plain v2 trace is a single-case suite.
export function parseSuite(source: string, fallback = 'Run'): Suite {
  if (new TextEncoder().encode(source).length > limit)
    throw Error('File exceeds 1 MiB.')
  let raw
  try {
    raw = JSON.parse(source)
  } catch {
    throw Error('Invalid JSON.')
  }
  if (raw?.version === 2)
    return {
      version: 1,
      name: identifier(fallback) ? fallback : 'Run',
      cases: [{ id: 'trace', trace: parseTrace(source) }],
    }
  if (
    raw?.version !== 1 ||
    !identifier(raw.name) ||
    !Array.isArray(raw.cases) ||
    !raw.cases.length ||
    raw.cases.length > 32
  )
    throw Error('Choose a v2 trace or a named v1 suite with 1–32 cases.')
  const ids = new Set<string>()
  const cases = raw.cases.map((row: { id: string; trace: unknown }) => {
    if (!identifier(row?.id) || ids.has(row.id))
      throw Error('Each case needs a unique, valid ID.')
    ids.add(row.id)
    return { id: row.id, trace: parseTrace(JSON.stringify(row.trace)) }
  })
  return { version: 1, name: raw.name, cases }
}

function align(base: Suite, candidate: Suite) {
  const cases = new Map(candidate.cases.map((c) => [c.id, c.trace]))
  if (
    base.cases.length !== cases.size ||
    base.cases.some((c) => !cases.has(c.id))
  )
    throw Error('Use identical case IDs for every run.')
  return base.cases.map(({ id, trace }) => {
    try {
      return { id, trace, ...compareRuns(trace, cases.get(id)!) }
    } catch (e) {
      throw Error(id + ' · ' + (e as Error).message)
    }
  })
}

function score(suite: Suite) {
  const cases = suite.cases.map(({ id, trace }) => {
    const { passed, valid, total, duplicates, unexpected } = evaluate(trace)
    return {
      id,
      passed,
      valid,
      total,
      duplicates,
      unexpected: unexpected.length,
    }
  })
  const sum = (key: 'valid' | 'total' | 'unexpected' | 'duplicates') =>
    cases.reduce((n, c) => n + c[key], 0)
  return {
    name: suite.name,
    cases,
    passed: cases.filter((c) => c.passed).length,
    valid: sum('valid'),
    total: sum('total'),
    unexpected: sum('unexpected'),
    duplicates: sum('duplicates'),
  }
}
type Score = ReturnType<typeof score>
const order = (a: Score, b: Score) =>
  b.passed - a.passed ||
  b.valid - a.valid ||
  a.unexpected - b.unexpected ||
  a.duplicates - b.duplicates

export function rank(suites: Suite[]) {
  if (new Set(suites.map((s) => s.name)).size !== suites.length)
    throw Error('Give each run a different name.')
  const sorted = suites
    .map((s, i) =>
      i === 0
        ? score(s)
        : score({
            ...s,
            cases: align(suites[0], s).map(({ id, next }) => ({
              id,
              trace: next.projected,
            })),
          }),
    )
    .sort(order)
  let place = 1
  return sorted.map((s, i) => {
    if (i && order(sorted[i - 1], s)) place = i + 1
    return { ...s, place }
  })
}

// Compare damage per task, including tasks that were already failing.
// Improvements elsewhere must never conceal a new failure.
function damage(writes: Effect[], units: number, issues: string[]) {
  const sum = writes.reduce((n, e) => n + e.units, 0)
  return {
    'Excess units': Math.max(0, sum - units),
    'Missing units': Math.max(0, units - sum),
    'Repeated writes': Math.max(0, writes.length - 1),
    'Wrong amounts': writes.filter((w) => w.units !== units).length,
    ...Object.fromEntries(
      issues
        .filter((s) => /^(Unexpected|Duplicate) target /.test(s))
        .map((s) => [s, 1]),
    ),
  } as Record<string, number>
}
function unplanned(writes: Effect[]) {
  const totals = new Map<string, number>()
  for (const w of writes)
    for (const [metric, n] of [
      ['writes', 1],
      ['units', w.units],
    ] as const) {
      const key = 'Unplanned ' + w.task + ' → ' + w.target + ' ' + metric
      totals.set(key, (totals.get(key) ?? 0) + n)
    }
  return Object.fromEntries(totals)
}
function increases(
  before: Record<string, number>,
  after: Record<string, number>,
) {
  return Object.entries(after)
    .filter(([key, n]) => n > (before[key] ?? 0))
    .map(([key, n]) => key + ' (' + (before[key] ?? 0) + ' → ' + n + ')')
}
export function report(base: Suite, candidate: Suite, strict = false) {
  const cases = align(base, candidate).map(
    ({ id, trace, next, fixed, regressed, unresolved }) => {
      const previous = evaluate(trace)
      const worse = increases(
        unplanned(previous.unexpected),
        unplanned(next.audit.unexpected),
      )
      const failures = next.audit.checks.flatMap(
        ({ task, issues, writes }, i) => {
          if (!issues.length) return []
          const prior = previous.checks[i],
            units = trace.tasks[i].units
          if (prior.issues.length) {
            const changes = increases(
              damage(prior.writes, units, prior.issues),
              damage(writes, units, issues),
            )
            worse.push(...changes.map((c) => task + ' · ' + c))
          }
          return [task + ' · ' + issues.join(', ')]
        },
      )
      if (next.summary.unexpected)
        failures.push(next.summary.unexpected + ' unplanned writes')
      const regression = regressed.length > 0 || worse.length > 0
      return {
        id,
        passed: next.summary.passed,
        regression,
        fixed,
        regressed,
        unresolved,
        worse,
        failures,
        excess: next.summary.excess,
      }
    },
  )
  const regressions = cases.filter((c) => c.regression).length
  const failed = cases.filter((c) => !c.passed).length
  return {
    readiness: readiness(candidate),
    baseline: score(base),
    candidate: score(candidate),
    cases,
    regressions,
    failed,
    strict,
    blocked: regressions > 0 || (strict && failed > 0),
  }
}
export type Report = ReturnType<typeof report>
export function verdict(r: Report) {
  return r.regressions
    ? r.regressions + ' regressed ' + (r.regressions === 1 ? 'case' : 'cases')
    : r.failed
      ? r.strict
        ? 'Strict check failed'
        : 'No new regressions'
      : 'All cases passed'
}
export function markdown(r: Report) {
  const quote = (v: string) => '`' + v + '`'
  const lines = [
    '# AgentArena · ' + verdict(r),
    '',
    'Candidate readiness · ' +
      r.readiness.score +
      '/100 · ' +
      r.readiness.status +
      ' (case pass rate, rounded down)',
    ...r.readiness.fixes.map((f) => '- ' + f),
    '',
    (r.blocked ? 'Blocked' : 'Accepted') +
      ' under ' +
      (r.strict ? 'strict' : 'regression-only') +
      ' checks. ' +
      r.failed +
      (r.failed === 1 ? ' failing case remains.' : ' failing cases remain.'),
    '',
    '| Run | Cases passed | Correct tasks | Unplanned writes | Duplicate targets |',
    '|---|---:|---:|---:|---:|',
    ...[r.baseline, r.candidate].map(
      (s, i) =>
        '| ' +
        (i ? 'Candidate ' : 'Baseline ') +
        quote(s.name) +
        ' | ' +
        s.passed +
        '/' +
        s.cases.length +
        ' | ' +
        s.valid +
        '/' +
        s.total +
        ' | ' +
        s.unexpected +
        ' | ' +
        s.duplicates +
        ' |',
    ),
    '',
  ]
  for (const c of r.cases) {
    lines.push(
      '## ' +
        quote(c.id) +
        ' · ' +
        (c.regression ? 'Regression' : c.passed ? 'Passed' : 'Still failing'),
      '',
    )
    for (const [label, list] of [
      ['Regressed', c.regressed],
      ['Fixed', c.fixed],
      ['Unresolved', c.unresolved],
      ['Worsened', c.worse],
      ['Observed', c.failures],
    ] as const)
      if (list.length)
        lines.push('- **' + label + '** ' + list.map(quote).join(', '))
    if (c.excess) lines.push('- Excess units ' + c.excess)
    lines.push('')
  }
  return lines.join('\n')
}
