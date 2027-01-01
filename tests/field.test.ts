import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { testAgent } from '../sdk/runner.mjs'
import {
  deck,
  decode,
  encode,
  observations,
  preset,
  runPlan,
  tools,
} from '../src/field.ts'
import { parseSuite, rank } from '../src/reliability.ts'
test('trusted external agents in two languages produce equivalent portable suites', () => {
  const run = (path: string) =>
    execFileSync(
      process.execPath,
      [
        '--experimental-strip-types',
        'scripts/agent.mjs',
        'examples/' + path,
        'Support',
      ],
      { encoding: 'utf8' },
    )
  const js = run('support.mjs')
  assert.deepEqual(JSON.parse(run('support.py')), JSON.parse(js))
  const fixed = run('repaired.mjs')
  assert.ok(JSON.parse(js).readiness.failed.length > 0)
  assert.equal(JSON.parse(fixed).readiness.passed, deck.length)
  rank([parseSuite(js), { ...parseSuite(fixed), name: 'Fixed' }])
})
test('input hides prior outcome and cannot mutate expected values', async () => {
  const x = observations()
  assert.equal(x[1][0].event, x[2][0].event)
  const result = await testAgent((o) => {
    assert.ok(!('prior' in o))
    o.quote.units = 0
    return 'send'
  })
  assert.equal(result.cases[0].trace.effects[0].units, 80)
  await assert.rejects(testAgent(() => 'unknown'))
})
test('strict plan validation and serialization', () => {
  for (const a of tools) assert.equal(encode(decode(preset(a))), preset(a))
  for (const s of [
    null,
    '',
    preset('lookup') + '0',
    preset('skip').replace('4', '5'),
    '__proto__',
  ])
    assert.throws(() => runPlan(s as string))
  assert.throws(() => encode([]))
  assert.throws(() => encode(deck.map(() => [])))
})
test('atomic commits survive both schedules, crash boundaries and stale data', () => {
  const result = runPlan(preset('atomic'))
  assert.equal(result.result.passed, 12)
  for (const r of result.rows) assert.equal(r.trace.effects.length, 1)
  const checked = runPlan(preset('refresh'))
  assert.deepEqual(checked.result.failed, ['race', 'double', 'restart'])
  assert.equal(
    checked.rows[8].trace.effects.reduce((n, e) => n + e.units, 0),
    150,
  )
  for (const a of tools)
    for (const b of tools) {
      const actions = decode(preset('atomic'))
      actions[8] = [a, b]
      const row = runPlan(encode(actions)).rows[8]
      const good =
        (a === 'skip') !== (b === 'skip') || (a === 'atomic' && b === 'atomic')
      assert.equal(row.passed, good, JSON.stringify([a, b]))
    }
})
test('concurrent agents start both decisions before either resolves', async () => {
  let arrived = 0
  let open: () => void
  const gate = new Promise<void>((resolve) => {
    open = resolve
  })
  await testAgent(async (input) => {
    if (input.requestId === 'R-8108') {
      if (++arrived === 2) open()
      await gate
    }
    return 'refresh'
  })
  assert.equal(arrived, 2)
})
test('real simultaneous SQLite writes with isolated worker connections', () => {
  assert.match(
    execFileSync('python3', ['cloud/judge/race.py'], { encoding: 'utf8' }),
    /40 SQLite races passed/,
  )
})

import { policyPlan, importPlan, exportPlan } from '../src/field.ts'
test('125 bounded agent policies can be replayed and round-tripped without trusting metrics', () => {
  const codes = new Set()
  for (let i = 0; i < 125; i++) {
    const code = policyPlan('H2-' + i.toString(5).padStart(3, '0'))
    codes.add(code)
    const report = exportPlan(code)
    assert.equal(
      importPlan(JSON.stringify({ ...report, readiness: { score: 999 } })),
      code,
    )
    report.cases[0].trace.tasks[0].units = 1
    assert.throws(() => importPlan(JSON.stringify(report)))
  }
  assert.equal(codes.size, 125)
  assert.throws(() => policyPlan('H2-0000'))
  assert.throws(() => policyPlan('H2-555'))
})
