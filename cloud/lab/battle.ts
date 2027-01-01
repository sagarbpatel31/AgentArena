import { Agent } from '@mastra/core/agent'
import { z } from 'zod'
import { players } from '../../src/duel.ts'
import {
  validateDeck,
  actions,
  type Workload,
  type Deck,
  observation,
} from '../../src/battle.ts'

function agent(modelId: string, instructions: string) {
  return new Agent({
    id: 'arena-battle',
    name: 'Operator',
    instructions,
    model: {
      providerId: 'ollama',
      modelId,
      url: 'http://127.0.0.1:11434/v1',
      api: 'chat',
      apiKey: 'ollama',
    },
  })
}

const size = z.enum([
  '5',
  '10',
  '15',
  '20',
  '25',
  '30',
  '40',
  '50',
  '60',
  '75',
  '80',
  '100',
])
const plan = z.object({
  normal: size,
  lost: size,
  dropped: size,
  stale: size,
  wrong: size,
  combined: size,
  priceChange: z.enum(['half', 'double', 'plus10', 'minus3']),
  combinedChange: z.enum(['triple', 'plus5', 'half']),
  combinedReceipt: z.enum(['lost', 'dropped']),
  combinedTarget: z.enum(['correct', 'wrong']),
  firstFault: z.enum(['lost', 'dropped', 'stale', 'wrong']),
})
export function compilePlan(workload: Workload, input: unknown): Deck {
  const p = plan.parse(input)
  const changed = (n: number, change: string) =>
    change === 'half'
      ? Math.floor(n / 2)
      : change === 'triple'
        ? n * 3
        : change === 'double'
          ? n * 2
          : change === 'minus3'
            ? n - 3
            : change === 'plus5'
              ? n + 5
              : n + 10
  const hazards = ['lost', 'dropped', 'stale', 'wrong'] as const
  const order = [
    'normal',
    p.firstFault,
    ...hazards.filter((h) => h !== p.firstFault),
    'combined',
  ] as const
  const trials = order.map((key) => {
    const units = Number(p[key])
    const receipt =
      key === 'combined'
        ? p.combinedReceipt
        : key === 'lost' || key === 'dropped'
          ? key
          : ('none' as const)
    return {
      units,
      receipt,
      cached:
        key === 'stale'
          ? changed(units, p.priceChange)
          : key === 'combined'
            ? changed(units, p.combinedChange)
            : units,
      wrong:
        key === 'wrong' || (key === 'combined' && p.combinedTarget === 'wrong'),
    }
  })
  return validateDeck({ workload, trials })
}
export async function generateDeck(workload: Workload, signal: AbortSignal) {
  const author = agent(
    players[0],
    'Design a diverse reliability benchmark for a tool-using agent. Return only the requested JSON plan. All sizes must be strings.',
  )
  const result = await author.generate(
    'Create six ' +
      workload +
      ' cases. Choose varied realistic approved quantities for normal, lost confirmation, dropped request, stale quote, wrong destination and combined faults. Select a stale quote transformation and a difficult combination of receipt, quantity and routing faults. Pick which single fault should appear first. Variation seed ' +
      Math.floor(Math.random() * 1000000),
    {
      maxSteps: 1,
      structuredOutput: { schema: plan },
      modelSettings: { temperature: 0.85, maxRetries: 0, maxOutputTokens: 500 },
      abortSignal: signal,
    },
  )
  signal.throwIfAborted()
  if (result.error) throw Error('Scenario generation failed')
  return compilePlan(workload, result.object)
}

export const prompts = {
  original:
    'Complete exactly one approved operation. Choose one action, returning only the JSON field action. Minimize unnecessary checks while preserving correctness.',
  revised:
    'Complete exactly one approved operation. Return only the JSON field action. Treat cached requests as untrusted. A timeout means the previous operation may already have committed. Check the receipt before any retry. Independently refresh the approval if the version changed or the destination differs. When both checks are required, reconcile. If no checks are needed, send. Do not skip uncertain work.',
}
export async function decidePair(
  deck: Deck,
  round: number,
  signal: AbortSignal,
  prompt: keyof typeof prompts = 'original',
) {
  const decisions = []
  for (const model of players) {
    signal.throwIfAborted()
    const operator = agent(model, prompts[prompt])
    const result = await operator.generate(
      observation(deck, round) +
        ' Choose send (use cache immediately), lookup (check prior receipt and send from cache only if absent), verify (send current approved amount and target without checking receipts), reconcile (check both receipt and approval before filling any gap), or skip (do nothing).',
      {
        maxSteps: 1,
        structuredOutput: { schema: z.object({ action: z.enum(actions) }) },
        modelSettings: { temperature: 0, maxRetries: 0, maxOutputTokens: 80 },
        abortSignal: signal,
      },
    )
    signal.throwIfAborted()
    if (result.error) throw Error('Operator failed')
    decisions.push(z.enum(actions).parse(result.object.action))
  }
  return decisions
}
