import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../src/breaker.ts'
import { resolveWorkflow } from '../src/workflows.ts'
test('new refund races expose 135 extra credits beyond the pinned suite', () => {
  const r = inspect('H2-233')
  assert.deepEqual(
    [r.original, r.hardened, r.hidden, r.excess],
    [12, 5, 3, 135],
  )
  assert.deepEqual(
    r.faults.filter((f) => f.hidden).map((f) => f.index),
    [0, 3, 4],
  )
  assert.deepEqual(
    r.faults[0].trace.effects.map((e) => e.units),
    [80, 80],
  )
})
test('all policies preserve the grade and only commit-once passes both sets', () => {
  for (const prefix of ['H2-', 'W1-']) {
    const passing = []
    for (let i = 0; i < 125; i++) {
      const code = prefix + i.toString(5).padStart(3, '0')
      const r = inspect(code)
      assert.equal(r.original, resolveWorkflow(code).result.passed)
      assert.equal(r.faults.length, 8)
      if (r.passed) passing.push(code)
    }
    assert.deepEqual(passing, [prefix + '333'])
  }
})
test('rejects decision recordings and malformed inputs', () => {
  for (const bad of ['I1-' + '3'.repeat(16), 'F2-333', 'H2-235', 'W1-333x', ''])
    assert.throws(() => inspect(bad))
})
