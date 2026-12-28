import { writeFile } from 'node:fs/promises'
import { createWorkflow, createStep } from '@mastra/core/workflows'
import { z } from 'zod'
import { summary } from '../../src/engine.ts'

const fault = z.enum(['timeout', 'stale', 'crash'])
const input = z.object({
  scenario: z.enum(['airline', 'refunds']),
  timeout: z.boolean(),
  stale: z.boolean(),
  crash: z.boolean(),
})
const result = z.object({
  fault,
  extraCorrect: z.number(),
  avoidedDuplicates: z.number(),
  savedCredits: z.number(),
})
const report = z.array(result)
const rerun = createStep({
  id: 'isolate-faults',
  inputSchema: input,
  outputSchema: report,
  execute: async ({ inputData: plan }) => {
    const baseline = summary({ ...plan, recovery: false })
    return fault.options
      .filter((key) => plan[key])
      .map((key) => {
        const without = summary({ ...plan, [key]: false, recovery: false })
        return {
          fault: key,
          extraCorrect: without.valid - baseline.valid,
          avoidedDuplicates: baseline.duplicates - without.duplicates,
          savedCredits:
            plan.scenario === 'refunds' ? baseline.excess - without.excess : 0,
        }
      })
  },
})
const prioritize = createStep({
  id: 'prioritize-by-impact',
  inputSchema: report,
  outputSchema: report,
  execute: async ({ inputData }) =>
    [...inputData].sort(
      (a, b) =>
        b.savedCredits - a.savedCredits ||
        b.extraCorrect - a.extraCorrect ||
        b.avoidedDuplicates - a.avoidedDuplicates,
    ),
})
const workflow = createWorkflow({
  id: 'diagnose-run',
  inputSchema: input,
  outputSchema: report,
})
  .then(rerun)
  .then(prioritize)
  .commit()

// The domain has 2 × 8 finite configurations. Generate the ablation report
// once per build so that the standalone file also supports diagnosis.
const reports: Record<string, z.infer<typeof report>> = {}
for (const scenario of input.shape.scenario.options) {
  for (let mask = 0; mask < 8; mask++) {
    const plan = {
      scenario,
      timeout: Boolean(mask & 1),
      stale: Boolean(mask & 2),
      crash: Boolean(mask & 4),
    }
    const run = await workflow.createRun()
    const outcome = await run.start({ inputData: plan })
    if (outcome.status !== 'success')
      throw Error('Analysis did not complete: ' + outcome.status)
    reports[scenario + '-' + mask] = outcome.result
  }
}
await writeFile(
  new URL('../../src/impact.json', import.meta.url),
  JSON.stringify(reports, null, 2) + '\n',
)
console.log('Generated', Object.keys(reports).length, 'Mastra fault reports')
