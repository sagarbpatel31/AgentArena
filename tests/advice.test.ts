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
