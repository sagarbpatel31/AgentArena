import { type Tool, type runPlan, deck, settle } from './field.ts'
type Row = ReturnType<typeof runPlan>['rows'][number]
export function diagnose(row: Row) {
  if (!row.trace.effects.length) return 'missing'
  if (row.trace.effects.length > 1)
    return row.trace.effects.some((e) => e.agent === 'Original')
      ? 'duplicate'
      : 'race'
  return row.trace.effects[0].target !== 'A' ? 'destination' : 'amount'
}
export function checkAdvice(
  index: number,
  input: { explanation: string; repair: Tool },
) {
  const t = deck[index]
  const explanation = input.explanation.trim()
  if (
    !explanation ||
    explanation.length > 650 ||
    /[<>]/.test(explanation) ||
    !['lookup', 'refresh', 'atomic'].includes(input.repair)
  )
    throw Error('Unsupported suggestion')
  const tested = settle(t, Array(t.workers).fill(input.repair))
  return { explanation, repair: input.repair, passed: tested.passed }
}

// Generate source only from validated tool identifiers. Model text is never evaluated.
export function examplePatch(tool: Tool) {
  if (!['lookup', 'refresh', 'atomic'].includes(tool))
    throw Error('Unsupported tool')
  return (
    "export default function decide({ requestId }) {\n  if (!requestId) return 'skip'\n  return '" +
    tool +
    "'\n}\n"
  )
}
