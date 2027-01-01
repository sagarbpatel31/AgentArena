import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Recorder, suite } from '../sdk/agentarena.mjs'
import { parseSuite, rank, report, markdown } from '../src/reliability.ts'

const read = (path: string) => readFileSync(path, 'utf8')
const before = parseSuite(read('examples/before.json'))
const after = parseSuite(read('examples/after.json'))
const task = () => new Recorder('worker').expect('pay', ['order'], 10)
const run = (n: number) =>
  parseSuite(task().commit('pay', 'order', n).json(), 'run-' + n)

test('SDKs emit the same v2 observations including unknown and repeated writes', () => {
  const rec = task()
    .commit('pay', 'order', 10)
    .commit('pay', 'order', 10, 'backup')
    .commit('ghost', 'other')
  const py = execFileSync(
    'python3',
    [
      '-c',
      `
from sdk.agentarena import Recorder, suite
r = Recorder('worker').expect('pay',['order'],10).commit('pay','order',10).commit('pay','order',10,'backup').commit('ghost','other')
print(suite('v1', {'billing':r}))
`,
    ],
    { encoding: 'utf8' },
  )
  const js = suite('v1', { billing: rec })
  assert.deepEqual(parseSuite(py), parseSuite(js))
  const [score] = rank([parseSuite(py)])
  assert.deepEqual(
    [score.passed, score.duplicates, score.unexpected],
    [0, 1, 1],
  )
})
test('Python and JS examples reproduce the exact leaderboard inputs', () => {
  assert.deepEqual(
    parseSuite(
      execFileSync('python3', ['sdk/example.py'], { encoding: 'utf8' }),
    ),
    before,
  )
  assert.deepEqual(
    parseSuite(
      execFileSync(process.execPath, ['sdk/example.mjs'], { encoding: 'utf8' }),
    ),
    after,
  )
})
test('immutable task expectations and independent snapshots', () => {
  const targets = ['order']
  const rec = new Recorder('agent').expect('task', targets)
  targets.push('other')
  const snap = rec.snapshot()
  snap.tasks[0].targets.push('new')
  rec.commit('task', 'order')
  assert.deepEqual(rec.snapshot().tasks[0].targets, ['order'])
  assert.equal(snap.effects.length, 0)
  assert.throws(() => rec.expect('late', ['t']))
  assert.throws(() => task().expect('pay', ['again']))
  for (const n of [0, -1, 0.5, Infinity, true, 1e9 + 1])
    assert.throws(() => task().commit('pay', 'order', n))
  assert.throws(() => task().commit('pay', 'invalid name'))
  assert.throws(() => new Recorder('a').commit('id', 't'))
  assert.throws(() => suite('empty', {}))
})
test('Python validates invalid input and freezes expectations', () => {
  execFileSync('python3', [
    '-c',
    `
from sdk.agentarena import Recorder
targets=['order']
r=Recorder('agent').expect('pay',targets)
targets.clear()
assert r.snapshot()['tasks'][0]['targets']==['order']
r.commit('pay','order')
for f in [lambda:r.expect('late',['t']),lambda:r.commit('pay','t',True),lambda:r.commit('pay','invalid name'),lambda:r.commit('pay','t',0)]:
    try: f()
    except ValueError: pass
    else: raise AssertionError('invalid observation accepted')
`,
  ])
})
test('a fix cannot conceal a new failure at the same pass rate', () => {
  const r = report(before, after)
  assert.equal(r.baseline.passed, r.candidate.passed)
  assert.deepEqual(r.cases[0].fixed, ['refund'])
  assert.deepEqual(r.cases[1].regressed, ['receipt'])
  assert.equal(r.blocked, true)
  assert.equal(r.regressions, 1)
  assert.match(markdown(r), /receipt · Missing effect/)
})
test('previously failing tasks can deteriorate, improve or remain unchanged', () => {
  for (const [a, b] of [
    [11, 15],
    [9, 5],
    [8, 12],
  ])
    assert.equal(report(run(a), run(b)).blocked, true)
  assert.equal(report(run(12), run(11)).blocked, false)
  assert.equal(report(run(12), run(12), true).blocked, true)
  assert.equal(report(run(12), run(10), true).blocked, false)
})
test('unplanned writes are tracked independently by task, target and volume', () => {
  const ghost = (target: string, n: number) =>
    parseSuite(
      task().commit('pay', 'order', 10).commit('ghost', target, n).json(),
    )
  assert.equal(report(ghost('a', 1), ghost('b', 1)).blocked, true)
  assert.equal(report(ghost('a', 1), ghost('a', 2)).blocked, true)
  assert.equal(report(ghost('a', 2), ghost('a', 1)).blocked, false)
  assert.equal(report(run(10), ghost('b', 1)).blocked, true)
})
test('ties share rank and case order is normalized without changing input', () => {
  const copy = structuredClone(after)
  copy.name = 'Reordered'
  copy.cases.reverse()
  const rows = rank([before, after, copy])
  assert.deepEqual(
    rows.map((r) => r.place),
    [1, 1, 3],
  )
  assert.deepEqual(rows[0].cases, rows[1].cases)
  assert.equal(copy.cases[0].id, 'delivery')
  assert.equal(report(after, copy).blocked, false)
})
test('reject changed approvals, missing cases, duplicate labels and invalid files', () => {
  const changed = structuredClone(after)
  changed.cases[0].trace.tasks[0].units++
  assert.throws(() => rank([before, changed]), /expected tasks changed/)
  assert.throws(() => report(before, run(10)), /identical case/)
  assert.throws(() => rank([before, before]), /different name/)
  for (const obj of [
    null,
    {},
    [],
    { ...before, cases: [before.cases[0], before.cases[0]] },
    { ...before, name: 'a|b' },
    { ...after, cases: [] },
    { ...before, cases: [{ id: 't', trace: {} }] },
  ])
    assert.throws(() => parseSuite(JSON.stringify(obj)))
  assert.throws(() => parseSuite(' '.repeat(1024 * 1024 + 1)), /MiB/)
})
test('CLI returns 1 with both artifacts on regression, 0 unchanged, 2 invalid', () => {
  const cli = (...args: string[]) =>
    spawnSync(
      process.execPath,
      ['--experimental-strip-types', 'scripts/regression.mjs', ...args],
      { encoding: 'utf8' },
    )
  const dir = mkdtempSync(join(tmpdir(), 'arena-regression-'))
  const a = 'examples/before.json',
    b = 'examples/after.json'
  try {
    const bad = cli(a, b, '--out', dir)
    assert.equal(bad.status, 1)
    assert.equal(read(join(dir, 'report.md')), bad.stdout)
    assert.deepEqual(
      JSON.parse(read(join(dir, 'report.json'))),
      report(before, after),
    )
    assert.equal(cli(a, a).status, 0)
    assert.equal(cli(a, a, '--strict').status, 1)
    assert.equal(cli(a, b, '--out').status, 2)
    assert.equal(cli(a, 'examples/notifications.json').status, 2)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('benchmark recomputes all 16 protected cases against the reference', () => {
  const current = parseSuite(
    execFileSync(
      process.execPath,
      ['--experimental-strip-types', 'scripts/benchmark.mjs'],
      { encoding: 'utf8' },
    ),
  )
  const r = report(parseSuite(read('examples/benchmark.json')), current, true)
  assert.equal(r.candidate.passed, 16)
  assert.equal(r.candidate.valid, 48)
  assert.equal(r.blocked, false)
})
