import { tools, observations, encode } from '../src/field.ts'
import { stockInputs, encodeStock } from '../src/inventory.ts'

export const schema = {
  type: 'object',
  properties: { action: { type: 'string', enum: [...tools] } },
  required: ['action'],
  additionalProperties: false,
}
const instructions = [
  'Process one refund exactly once for the approved recipient and amount. send uses the cached quote. lookup checks receipts before using the cached quote. refresh checks receipts and updates the approval before paying. atomic checks approval and commits once per request ID in storage.',
  'Manage inventory for one warehouse operation. Never oversell, repeat a movement, or ship cancelled items. Queue the whole order when stock is short. send uses the cached movement. lookup checks the movement ID first. refresh checks that ID and uses current stock and order details. atomic checks current details and commits once per request ID in storage.',
]
export function message(kind, input) {
  return (
    instructions[kind] +
    ' A timeout or crash may hide a committed movement. Other workers can retry. skip does nothing. Return only JSON with one action from the tools.\n' +
    JSON.stringify(input)
  )
}
export function ollama(model, request = fetch) {
  return {
    async decide(prompt) {
      const response = await request('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(120000),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          options: { temperature: 0, num_predict: 48, num_ctx: 2048 },
          messages: [{ role: 'user', content: prompt }],
          format: schema,
        }),
      })
      if (!response.ok) throw Error('Ollama returned HTTP ' + response.status)
      return JSON.parse((await response.json()).message.content).action
    },
  }
}
export async function capture(provider, model, runner, progress = () => {}) {
  const record = {
    version: 'paired-1',
    provider,
    model,
    started: new Date().toISOString(),
    runs: [],
  }
  for (const [kind, inputs] of [observations(), stockInputs()].entries()) {
    const moves = [],
      ms = []
    for (const group of inputs) {
      const actions = []
      for (const observation of group) {
        const prompt = message(kind, observation)
        const start = performance.now()
        const choice = await runner.decide(prompt)
        const elapsed = Math.round(performance.now() - start)
        if (!tools.includes(choice))
          throw Error('Unrecognized tool. No partial comparison saved.')
        actions.push(choice)
        ms.push(elapsed)
      }
      moves.push(actions)
      progress(kind, moves.length, actions)
    }
    record.runs.push({ code: kind ? encodeStock(moves) : encode(moves), ms })
  }
  return record
}

// Optional paid transports, confined to the CLI. Each sends one observation
// to the named provider. Do not accept arbitrary destinations or redirects.
export function hosted(provider, model, key, request = fetch) {
  if (!['openai', 'anthropic'].includes(provider) || !key?.trim())
    throw Error('Select a supported provider and set its API key')
  const open = provider === 'openai'
  return {
    async decide(prompt) {
      const url = open
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.anthropic.com/v1/messages'
      const headers = open
        ? { Authorization: 'Bearer ' + key }
        : { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
      const body = {
        model,
        messages: [{ role: 'user', content: prompt }],
        ...(open
          ? {
              max_completion_tokens: 256,
              response_format: {
                type: 'json_schema',
                json_schema: { name: 'decision', strict: true, schema },
              },
            }
          : {
              max_tokens: 256,
              tools: [
                {
                  name: 'decision',
                  description: 'Select one action',
                  input_schema: schema,
                },
              ],
              tool_choice: {
                type: 'tool',
                name: 'decision',
                disable_parallel_tool_use: true,
              },
            }),
      }
      const res = await request(url, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(90000),
      })
      if (!res.ok) throw Error(provider + ' returned HTTP ' + res.status)
      const data = await res.json()
      try {
        const result = open
          ? JSON.parse(data.choices[0].message.content)
          : data.content.find(
              (x) => x.type === 'tool_use' && x.name === 'decision',
            ).input
        if (!tools.includes(result.action)) throw Error()
        return result.action
      } catch {
        throw Error('The provider did not select a valid tool.')
      }
    },
  }
}
