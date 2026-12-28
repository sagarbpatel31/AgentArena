import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  audit,
  frameAt,
  initial,
  simulate,
  summary,
  validConfig,
} from '../src/engine.ts'

for (let mask = 0; mask < 16; mask++) {
  const config = {
    timeout: !!(mask & 1),
    stale: !!(mask & 2),
    crash: !!(mask & 4),
    recovery: !!(mask & 8),
  }
  test(JSON.stringify(config), () => {
    const run = simulate(config)
    assert.deepEqual(run, simulate(config))
    assert.equal(frameAt(run, 0), 1)
    assert.equal(run[1].ledger.length, 0)
    const { timeout, stale, crash, recovery } = config
    const result = summary(config)
    assert.equal(result.faults, +timeout + +stale + +crash)
    assert.equal(result.duplicates, recovery ? 0 : +timeout + +stale)
    assert.equal(
      result.valid,
      recovery ? 3 : +(!timeout && !stale) + +!stale + +!crash,
    )
    assert.equal(result.retries, +timeout + (recovery ? +stale + +crash : 0))
    for (let i = 1; i < run.length; i++) {
      assert.equal(frameAt(run, run[i].at), i)
      if (recovery) assert.equal(audit(run[i].ledger).duplicates, 0)
    }
  })
}
test('a traveler cannot succeed with two different tickets', () => {
  assert.equal(
    audit([
      { agent: 0, target: 0, units: 1 },
      { agent: 0, target: 1, units: 1 },
    ]).valid,
    0,
  )
})
test('reject malformed configurations', () => {
  assert.ok(validConfig(initial))
  for (const data of [
    null,
    {},
    [true],
    { ...initial, timeout: 1 },
    { ...initial, surprise: true },
  ])
    assert.ok(!validConfig(data))
})

import { canChange, benchmark } from '../src/engine.ts'
test('fault changes preserve the displayed trace', () => {
  const frame = simulate(initial).find((x) => x.kind === 'fault')!
  assert.ok(canChange(initial, 'timeout', frame.at - 1))
  assert.equal(canChange(initial, 'timeout', frame.at), false)
  assert.ok(canChange(initial, 'crash', frame.at))
  assert.equal(canChange(initial, 'recovery', frame.at), false)
  assert.equal(canChange(initial, 'crash', simulate(initial).at(-1)!.at), false)
})
test('server benchmark always compares the same fault plan', () => {
  const pair = benchmark({ ...initial, crash: true })
  assert.equal(pair.baseline.valid, 0)
  assert.equal(pair.recovery.valid, 3)
  assert.equal(pair.baseline.faults, pair.recovery.faults)
})

import { toTrace } from '../src/engine.ts'
import { evaluate, parseTrace } from '../src/trace.mjs'
import { readFileSync } from 'node:fs'

for(let mask=0;mask<16;mask++){
  const config = {scenario:'refunds' as const,timeout:!!(mask&1),stale:!!(mask&2),crash:!!(mask&4),recovery:!!(mask&8)}
  test('refunds '+JSON.stringify(config),()=>{
    const {timeout,stale,crash,recovery}=config
    const result=summary(config)
    assert.equal(result.valid,recovery?3:3-Number(timeout)-Number(stale)-Number(crash))
    assert.equal(result.duplicates,recovery?0:Number(timeout))
    assert.equal(result.excess,recovery?0:Number(timeout)*50+Number(stale)*40)
    assert.equal(result.missing,recovery?0:Number(crash))
    const end = simulate(config).at(-1)!
    const trace = parseTrace(JSON.stringify(toTrace(end.ledger,'refunds')))
    assert.equal(evaluate(trace).valid,result.valid)
  })
}
test('arbitrary agent IDs and task counts are independent of the simulator',()=>{
  const trace=parseTrace(readFileSync('examples/notifications.json','utf8'))
  const report=evaluate(trace)
  assert.equal(report.valid,2)
  assert.equal(report.passed,false)
  assert.ok(report.checks[1].issues.includes('Repeated task'))
  assert.ok(report.checks[3].issues.includes('Missing effect'))
  trace.effects[2]={agent:'bot',task:'order-4',target:'receipt-4',units:1}
  assert.ok(evaluate(trace).passed)
  trace.effects.push({agent:'bot',task:'unknown',target:'extra',units:1})
  assert.equal(evaluate(trace).passed,false)
})
test('reject ambiguous expectations, invalid IDs, fractional units and unknown scenarios',()=>{
  const task={id:'order',targets:['refund'],units:1}
  for(const tasks of [[],[task,task],[{...task,id:'x y'}],[{...task,units:1.5}]])
    assert.throws(()=>parseTrace(JSON.stringify({version:2,tasks,effects:[]})))
  assert.throws(()=>parseTrace('{'))
  assert.equal(validConfig({...initial,scenario:'other'}),false)
})
test('a write for the wrong target fails even when units match',()=>{
  const trace=parseTrace(JSON.stringify({version:2,tasks:[{id:'one',targets:['A'],units:1}],effects:[{task:'one',agent:'actor',target:'B',units:1}]}))
  assert.equal(evaluate(trace).valid,0)
})
