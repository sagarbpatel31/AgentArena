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
      { agent: 0, seat: 0 },
      { agent: 0, seat: 1 },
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
