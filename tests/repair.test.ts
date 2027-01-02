import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../src/breaker.ts'
import { suggest, adapter } from '../src/repair.ts'
import captures from '../examples/repairs.json' with { type: 'json' }
import { testAgent } from '../sdk/runner.mjs'
for (const proposal of Object.values(captures)) {
  test(
    'retest recorded ' +
      proposal.rule +
      ' and run downloaded source through SDK',
    async () => {
      const before = inspect(proposal.rule)
      const fixed = suggest(before, proposal)
      assert.equal(fixed.source, 'model')
      assert.equal(fixed.after.passed, true)
      assert.deepEqual(
        fixed.changes.map((c) => c.event),
        ['new'],
      )
      const { default: decide } = await import(
        'data:text/javascript,' + encodeURIComponent(adapter(fixed.after.rule))
      )
      const run = await testAgent(
        decide,
        'Verified',
        before.stock ? 'inventory' : 'refunds',
      )
      assert.equal(run.readiness.passed, 12)
      assert.equal(decide({ requestId: 'x', event: 'other' }), 'skip')
    },
  )
  test(
    'rejects ineffective, mismatched and unsafe suggestions ' + proposal.rule,
    () => {
      for (const bad of [
        { repair: 'refresh' },
        { repair: 'eval' },
        { rule: 'H2-444' },
        { explanation: '<script>' },
      ]) {
        const result = suggest(inspect(proposal.rule), { ...proposal, ...bad })
        assert.equal(result.source, 'simulator')
        assert.equal(result.after.passed, true)
      }
    },
  )
}
test('every three-event policy has a verified repair or already passes', () => {
  for (const prefix of ['W1-', 'H2-'])
    for (let i = 0; i < 125; i++) {
      const before = inspect(prefix + i.toString(5).padStart(3, '0'))
      const fixed = suggest(before)
      assert.equal(fixed.after.rule, prefix + '333')
      assert.equal(fixed.changes.length === 0, before.passed)
    }
})
