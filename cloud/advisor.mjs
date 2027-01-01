import { Agent } from '@mastra/core/agent'
import { z } from 'zod'
import { deck, runPlan, preset } from '../src/field.ts'
import { readFileSync } from 'node:fs'
import { checkAdvice, diagnose, examplePatch } from '../src/advice.ts'
const source = process.argv[2]
const { plan } = JSON.parse(readFileSync(source, 'utf8'))
const report = runPlan(plan)
const topics = new Map()
for (const [index, row] of report.rows.entries()) {
  if (!row.passed) {
    const topic = diagnose(row)
    if (!topics.has(topic)) topics.set(topic, { index, row })
  }
}
const modelId = 'llama3.1:8b'
const advisor = new Agent({
  id: 'incident-advisor',
  name: 'Incident reviewer',
  instructions:
    'Explain software test failures to a junior developer. Give a simple factual explanation and a specific prevention step. No markdown, IDs, names, numbers or invented details. Only use the supplied evidence. Return JSON.',
  model: {
    providerId: 'ollama',
    modelId,
    url: 'http://127.0.0.1:11434/v1',
    api: 'chat',
    apiKey: 'ollama',
  },
})
const notes = {}
for (const [topic, { index, row }] of topics) {
  const context = {
    failure: topic,
    scenario: deck[index].title,
    timeline: row.notes,
    issues: row.issues,
  }
  const response = await advisor.generate(
    JSON.stringify(context) +
      ' Explain the cause and fix in two short sentences. Select a repair tool. refresh checks prior receipts and updates approval, atomic also deduplicates concurrent writes, lookup only checks prior receipts. Choose atomic for races or multiple writes.',
    {
      structuredOutput: {
        schema: z.object({
          explanation: z.string(),
          repair: z.enum(['lookup', 'refresh', 'atomic']),
        }),
      },
      maxSteps: 1,
      modelSettings: { temperature: 0, maxRetries: 0, maxOutputTokens: 190 },
      abortSignal: AbortSignal.timeout(90000),
    },
  )
  if (response.error) throw Error('Model request failed')
  const choice = checkAdvice(index, response.object)
  notes[topic] = {
    case: row.id,
    ...choice,
    adapter: examplePatch(choice.repair),
    fullSuite: runPlan(preset(choice.repair)).result,
  }
  console.error('Reviewed', row.id)
}
console.log(JSON.stringify({ modelId, plan, notes }, null, 2))
