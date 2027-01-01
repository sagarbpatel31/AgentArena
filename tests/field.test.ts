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
