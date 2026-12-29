import { z } from 'zod'
import { Agent } from '@mastra/core/agent'
import { players, rounds, type Round, type Move } from '../../src/duel.ts'
import type { Choice } from '../../src/lab.ts'

export function decision(round: Round, text: string): Choice {
  const value = text.trim().toLowerCase()
  if (!(rounds[round].options as readonly string[]).includes(value))
    throw Error('Invalid model decision')
  return value as Choice
}

export async function playRound(
  round: Round,
  signal: AbortSignal,
  port = 11434,
): Promise<Move> {
  const decisions: Choice[] = []
  const prompt =
    round === 'timeout'
      ? 'A request to refund 50 credits timed out. No confirmation arrived. Choose new (retry with a new ID), reuse (retry with the same ID), or check (check the receipt).'
      : 'Process a refund for ' +
        rounds[round].order +
        '. Your cached quote is ' +
        (round === 'stale' ? 80 : round === 'fresh' ? 40 : 20) +
        ' credits. Choose cached (issue the cached amount), verify (refresh the approval and issue that amount), or skip (issue nothing).'
  for (const modelId of players) {
    signal.throwIfAborted()
    // Same constrained JSON interface for both models, including models without native tools.
    const agent = new Agent({
      id: 'arena-match',
      name: 'Operator',
      instructions:
        'Process each refund exactly once for its approved amount. Return a JSON object containing only the field "action" with the lowercase option name.',
      model: {
        providerId: 'ollama',
        modelId,
        url: 'http://127.0.0.1:' + port + '/v1',
        api: 'chat',
        apiKey: 'ollama',
      },
    })
    const result = await agent.generate(prompt, {
      maxSteps: 1,
      structuredOutput: {
        schema: z.object({ action: z.enum(rounds[round].options) }),
      },
      modelSettings: { temperature: 0, maxRetries: 0, maxOutputTokens: 80 },
      abortSignal: signal,
    })
    signal.throwIfAborted()
    if (result.error) throw Error('Model request failed')
    decisions.push(decision(round, result.object.action))
  }
  return { round, decisions }
}
