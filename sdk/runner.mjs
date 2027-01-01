// Trusted local adapters only. The adapter receives an observation, never the expected ledger.
import { Recorder, suite } from './agentarena.mjs'
import { stockInputs, encodeStock, stockReport } from '../src/inventory.ts'
import { observations, encode, runPlan } from '../src/field.ts'

export async function testAgent(
  decide,
  name = 'External',
  workflow = 'refunds',
) {
  if (!['refunds', 'inventory'].includes(workflow))
    throw Error('Unknown workflow')
  const stock = workflow === 'inventory'
  const moves = []
  for (const workers of stock ? stockInputs() : observations()) {
    moves.push(
      await Promise.all(
        workers.map(async (input) => decide(structuredClone(input))),
      ),
    )
  }
  const report = stock
    ? stockReport(encodeStock(moves))
    : runPlan(encode(moves))
  const cases = {}
  for (const { id, trace } of report.rows) {
    const task = trace.tasks[0]
    const rec = new Recorder(name).expect(task.id, task.targets, task.units)
    for (const write of trace.effects)
      rec.commit(write.task, write.target, write.units, write.agent)
    cases[id] = rec
  }
  return {
    ...JSON.parse(suite(name, cases)),
    plan: report.code,
    readiness: report.result,
  }
}
