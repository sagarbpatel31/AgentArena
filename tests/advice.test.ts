import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkAdvice, examplePatch, diagnose } from '../src/advice.ts'
import { deck, preset, runPlan, type Tool } from '../src/field.ts'
import { testAgent } from '../sdk/runner.mjs'
import decide from '../examples/support.mjs'
import capture from '../examples/support-advice.json' with { type: 'json' }
test('captured Llama review corresponds to the current external adapter and failing cases', async () => {
  assert.equal((await testAgent(decide)).plan, capture.plan)
  const report = runPlan(capture.plan)
  for (const [topic, note] of Object.entries(capture.notes)) {
    const i = deck.findIndex((t) => t.id === note.case)
    assert.equal(report.rows[i].passed, false)
    assert.equal(diagnose(report.rows[i]), topic)
    assert.equal(
      checkAdvice(i, { ...note, repair: note.repair as Tool }).passed,
      true,
    )
  }
})
test('each emitted adapter executes and matches its replay', async () => {
  for (const tool of ['lookup', 'refresh', 'atomic'] as const) {
    const source = examplePatch(tool)
    const adapter = await import(
      'data:text/javascript,' + encodeURIComponent(source)
    )
    assert.equal((await testAgent(adapter.default)).plan, preset(tool))
  }
})
test('an insufficient patch still fails and unsupported output cannot produce source', () => {
  assert.equal(
    checkAdvice(8, { repair: 'refresh', explanation: 'Test' }).passed,
    false,
  )
  assert.throws(() => examplePatch('throw' as Tool))
  assert.throws(() =>
    checkAdvice(1, { repair: 'refresh', explanation: '<script>' }),
  )
})

import gemma from '../examples/gemma-field.json' with { type: 'json' }
import gemmaReview from '../examples/gemma-advice.json' with { type: 'json' }
import { importPlan, resolvePlan } from '../src/field.ts'
test('two 6/12 scores hide distinct incident classes and the generated SDK adapter replays successfully', async () => {
  const observed = resolvePlan(importPlan(JSON.stringify(gemma)))
  const baseline = resolvePlan('H2-011')
  assert.equal(observed.code, gemmaReview.plan)
  assert.equal(observed.result.passed, 6)
  assert.equal(baseline.result.passed, 6)
  assert.equal(observed.rows.filter((r) => !r.trace.effects.length).length, 6)
  assert.equal(
    baseline.rows.filter((r) => r.trace.effects.length > 1).length,
    3,
  )
  const patch = gemmaReview.notes.missing
  assert.equal(patch.adapter, examplePatch(patch.repair as Tool))
  const adapter = await import(
    'data:text/javascript,' +
      encodeURIComponent(examplePatch(patch.repair as Tool))
  )
  assert.deepEqual(
    (await testAgent(adapter.default)).readiness,
    patch.fullSuite,
  )
})
