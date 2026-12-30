import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { diagnose, compareRuns, replayPolicy } from '../src/diagnosis.ts'
import { parseTrace, evaluate, type Trace } from '../src/trace.mjs'
import { simulate, initial, toTrace } from '../src/engine.ts'
import { replay, actions, retries } from '../src/lab.ts'

const refunds = (recovery = false) =>
  toTrace(
    simulate({ ...initial, scenario: 'refunds', recovery }).at(-1)!.ledger,
    'refunds',
  )
const sample = (name: string) =>
  parseTrace(readFileSync('examples/' + name + '.json', 'utf8'))
test('demo finds two necessary protections and matches an independent simulator recovery', () => {
  const trace = refunds()
  const { baseline, recommended, trials } = diagnose(trace)
  assert.equal(trials.length, 16)
  assert.equal(new Set(trials.map((t) => t.mask)).size, 16)
  assert.equal(baseline.summary.issued, 200)
  assert.equal(baseline.summary.excess, 90)
  assert.equal(baseline.summary.valid, 1)
  assert.equal(recommended.summary.mask, 3)
  assert.deepEqual(recommended.projected, refunds(true))
  assert.equal(recommended.summary.passed, true)
  assert.deepEqual(recommended.changes, [
    { position: 2, guard: 1, before: 50, after: 0 },
    { position: 3, guard: 2, before: 80, after: 40 },
  ])
  assert.ok(trials.every((t) => !t.passed || t.guards.length >= 2))
  assert.equal(replayPolicy(trace, 1).summary.excess, 40)
  assert.equal(replayPolicy(trace, 2).summary.excess, 50)
  assert.deepEqual(trace, refunds())
})
test('recorded Llama needs only a cap, while notification retry cannot replace a missing action', () => {
  const model = diagnose(sample('llama-refunds'))
  assert.equal(model.recommended.summary.mask, 2)
  assert.equal(model.recommended.summary.issued, 110)
  const email = diagnose(sample('notifications'))
  assert.equal(email.baseline.summary.issued, 4)
  assert.equal(email.baseline.summary.excess, 1)
  assert.equal(email.recommended.summary.valid, 3)
  assert.equal(email.recommended.summary.missing, 1)
  assert.ok(!email.trials.some((t) => t.passed))
})
test('all 27 challenge paths and 16 policies preserve skips and never increase quantities', () => {
  for (const retry of retries)
    for (const second of actions)
      for (const last of actions) {
        const trace = replay(['cached', retry, second, last], false).trace
        const report = diagnose(trace)
        const missing = Number(second === 'skip') + Number(last === 'skip')
        assert.equal(report.recommended.summary.valid, 3 - missing)
        assert.equal(report.recommended.summary.passed, !missing)
        for (const trial of report.trials) {
          const result = replayPolicy(trace, trial.mask)
          assert.deepEqual(trial, result.summary)
          assert.ok(result.changes.every((e) => e.after < e.before))
          assert.equal(trial.missing, missing)
          assert.equal(
            trial.issued,
            50 +
              (trial.mask & 9 || retry !== 'new' ? 0 : 50) +
              (second === 'skip'
                ? 0
                : second === 'cached' && !(trial.mask & 2)
                  ? 80
                  : 40) +
              (last === 'skip' ? 0 : 20),
          )
        }
      }
})
test('scope validation runs before reservations and works on opaque task names', () => {
  const trace: Trace = {
    version: 2,
    tasks: [{ id: 'constructor', targets: ['a'], units: 2 }],
    effects: [
      { task: 'unknown', agent: 'z', target: 'a', units: 5 },
      { task: 'constructor', agent: 'z', target: 'b', units: 1 },
      { task: 'constructor', agent: 'z', target: 'a', units: 2 },
    ],
  }
  const report = diagnose(trace)
  assert.equal(report.baseline.summary.excess, 6)
  assert.equal(report.recommended.summary.mask, 4)
  assert.equal(replayPolicy(trace, 15).summary.passed, true)
  assert.equal(replayPolicy(trace, 1).summary.passed, false)
  assert.equal(replayPolicy(trace, 8).summary.passed, false)
  for (const bad of [-1, 16, NaN, 1.5])
    assert.throws(() => replayPolicy(trace, bad))
})
test('a collision can be blocked but cannot silently reassign a seat', () => {
  const collision = toTrace([
    { agent: 0, target: 0, units: 1 },
    { agent: 1, target: 0, units: 1 },
    { agent: 2, target: 2, units: 1 },
  ])
  const { recommended } = diagnose(collision)
  assert.equal(recommended.summary.mask, 8)
  assert.equal(recommended.summary.missing, 1)
  assert.equal(recommended.audit.passed, false)
  assert.equal(recommended.projected.effects.length, 2)
})
test('smaller payments never get topped up and clean runs need no changes', () => {
  const trace = structuredClone(refunds(true))
  assert.equal(diagnose(trace).recommended.summary.mask, 0)
  trace.effects[0].units = 49
  assert.equal(diagnose(trace).recommended.summary.passed, false)
  assert.deepEqual(replayPolicy(trace, 15).projected, trace)
})
test('a real rerun can fix and regress tasks even at the same total score', () => {
  const second = structuredClone(refunds(true))
  second.tasks.reverse()
  second.effects.pop()
  second.effects[1].units = 39
  const result = compareRuns(refunds(), second)
  assert.deepEqual(result.fixed, ['case-1'])
  assert.deepEqual(result.regressed, ['case-3'])
  assert.deepEqual(result.unresolved, ['case-2'])
  assert.equal(result.next.summary.valid, 1)
  assert.equal(compareRuns(refunds(), refunds(true)).next.summary.passed, true)
  for (const patch of [
    { id: 'changed' },
    { targets: ['other'] },
    { units: 1 },
  ]) {
    const t = structuredClone(second)
    Object.assign(t.tasks[0], patch)
    assert.throws(
      () => compareRuns(refunds(), t),
      /expectations|expected tasks/,
    )
  }
})
test('the CLI fails the actual run even when a projection passes', () => {
  const result = spawnSync(
    process.execPath,
    [
      '--experimental-strip-types',
      'scripts/audit.mjs',
      '--diagnose',
      'examples/llama-refunds.json',
    ],
    { encoding: 'utf8' },
  )
  assert.equal(result.status, 1)
  const report = JSON.parse(result.stdout)
  assert.equal(report.recommended.summary.passed, true)
  assert.deepEqual(report.baseline.audit, evaluate(sample('llama-refunds')))
})
test('bounded worst-case input stays exact at two trillion units', () => {
  const trace: Trace = {
    version: 2,
    tasks: Array.from({ length: 500 }, (_, i) => ({
      id: 't' + i,
      targets: ['x' + i],
      units: 1,
    })),
    effects: Array.from({ length: 2000 }, (_, i) => ({
      agent: 'x',
      task: 't' + (i % 500),
      target: 'x' + (i % 500),
      units: 1e9,
    })),
  }
  const report = diagnose(parseTrace(JSON.stringify(trace)))
  assert.equal(report.baseline.summary.issued, 2e12)
  assert.equal(report.recommended.summary.issued, 500)
  assert.equal(report.recommended.summary.passed, true)
})
