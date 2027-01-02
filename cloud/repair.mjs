import { Agent } from '@mastra/core/agent'
import { z } from 'zod'
import { inspect } from '../src/breaker.ts'
import { suggest, adapter } from '../src/repair.ts'
const model = 'llama3.1:8b'
const advisor = new Agent({
  id: 'repair',
  name: 'Policy repair',
  instructions:
    'Review the supplied two-worker transaction simulation. Give two short plain English sentences explaining the failure and preventing it with a single transaction. Choose a repair action for failing events. lookup checks an old receipt, refresh checks the latest request but two workers can still write, atomic checks the current request and commits only once per request ID. Use atomic for races. Return JSON.',
  model: {
    providerId: 'ollama',
    modelId: model,
    url: 'http://127.0.0.1:11434/v1',
    api: 'chat',
    apiKey: 'ollama',
  },
})
const captures = {}
const args = process.argv.slice(2)
const capture = args[0] === '--capture'
for (const rule of capture ? ['H2-233', 'W1-233'] : [args[0] ?? 'H2-233']) {
  const before = inspect(rule)
  let proposal
  if (!before.passed) {
    const evidence = before.faults
      .filter((f) => !f.passed)
      .slice(0, 3)
      .map(({ title, notes, issues }) => ({ title, notes, issues }))
    try {
      const result = await advisor.generate(
        JSON.stringify({
          workflow: before.stock ? 'inventory' : 'refunds',
          evidence,
        }),
        {
          structuredOutput: {
            schema: z.object({
              explanation: z.string(),
              repair: z.enum(['lookup', 'refresh', 'atomic']),
            }),
          },
          maxSteps: 1,
          modelSettings: {
            temperature: 0,
            maxRetries: 0,
            maxOutputTokens: 220,
          },
          abortSignal: AbortSignal.timeout(90000),
        },
      )
      if (!result.object) throw Error('Missing model output')
      proposal = { rule, model, ...result.object }
    } catch (e) {
      if (capture) throw e
      console.error('Model unavailable. Checking the simulator repair instead.')
    }
  }
  const fix = suggest(before, proposal)
  if (capture) {
    if (fix.source !== 'model') throw Error('Proposal failed verification')
    captures[rule] = proposal
  } else
    console.log(
      JSON.stringify(
        { before, proposal, ...fix, adapter: adapter(fix.after.rule) },
        null,
        2,
      ),
    )
}
if (capture) console.log(JSON.stringify(captures, null, 2))
