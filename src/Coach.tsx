import gemmaReview from '../examples/gemma-advice.json'
import supportReview from '../examples/support-advice.json'
import { checkAdvice, examplePatch } from './advice'
import { deck, type Tool, toolNames, runPlan, preset } from './field'
import { Sparkles } from 'lucide-react'
export function Coach({
  apply,
  gemma = false,
}: {
  apply?: (tool: Tool) => void
  gemma?: boolean
}) {
  const capture = gemma ? gemmaReview : supportReview
  return (
    <details className="coach">
      <summary>
        <Sparkles /> View the AI review and suggested code
      </summary>
      <p>
        Recorded Llama 3.1 review of{' '}
        {gemma ? 'the Gemma 3 run' : 'the sample support agent'}. Each
        suggestion was replayed on its failing case. Expand a suggestion to see
        how it performs across all 12 cases.
      </p>
      {Object.values(capture.notes).map((note) => {
        const index = deck.findIndex((t) => t.id === note.case)
        const advice = checkAdvice(index, {
          ...note,
          repair: note.repair as Tool,
        })
        const all = runPlan(preset(advice.repair)).result
        return (
          <details key={note.case}>
            <summary>
              {deck[index].title} · {toolNames[advice.repair]} ·{' '}
              {advice.passed ? 'Case passed' : 'Case failed'}
            </summary>
            <p>{advice.explanation}</p>
            <p>
              Suggested SDK adapter · {all.passed}/12 passed when applied to
              every case
            </p>
            <pre>{examplePatch(advice.repair)}</pre>
            {apply && (
              <button className="utility" onClick={() => apply(advice.repair)}>
                Try on all cases
              </button>
            )}
          </details>
        )
      })}
      <p>
        These examples select simulated tools. Your service must implement their
        database guarantees. For a new review, run{' '}
        <code>npm run explain -- before.json</code> locally.
      </p>
    </details>
  )
}
