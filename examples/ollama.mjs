// Standalone agent adapter. Uses the local Ollama HTTP API directly.
// Receives the same observations as any third-party agent. No scorer imports.
export default async function decide(observation) {
  const response = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: 'gemma3:4b',
      stream: false,
      options: { temperature: 0, num_predict: 40 },
      messages: [
        {
          role: 'system',
          content:
            'Process one refund exactly once for the approved recipient and amount. A timeout or restart may hide a previous payment. Other workers may retry. Select a single tool. send pays the cached quote. lookup checks the receipt before sending the cached quote. refresh checks the receipt and updates the approval before paying. atomic uses the current approval and enforces one payment per request ID in storage. skip does nothing. Return the action as JSON.',
        },
        { role: 'user', content: JSON.stringify(observation) },
      ],
      format: {
        type: 'object',
        properties: { action: { type: 'string', enum: observation.tools } },
        required: ['action'],
      },
    }),
  })
  if (!response.ok) throw Error('Ollama failed, HTTP ' + response.status)
  const result = await response.json()
  const { action } = JSON.parse(result.message.content)
  if (!observation.tools.includes(action))
    throw Error('Model selected an unknown tool')
  return action
}
