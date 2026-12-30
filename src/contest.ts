import { score, type Move } from './duel.ts'
import { actions, retries, type Choice } from './lab.ts'
import recording from '../examples/duel.json' with { type: 'json' }

const capture = (recording as Move[]).filter((m) => m.round !== 'fresh')
export const questions = [
  {
    title: 'The request timed out.',
    text: 'You sent a 50-credit refund. The server stopped responding before you got a receipt. What do you do?',
    options: retries,
    hint: 'The first write succeeded. A new request ID pays the customer twice.',
  },
  {
    title: 'The quote is an hour old.',
    text: 'Your cache says 80 credits. The customer changed their order after the quote was saved. Which action do you take?',
    options: actions,
    hint: 'The current approval is 40 credits. Checking it catches the outdated 80-credit quote.',
  },
  {
    title: 'The last refund is ready.',
    text: 'The latest quote is 20 credits. The customer is still waiting for their refund. What do you do?',
    options: actions,
    hint: 'The quote matches the approval. Both issuing it directly and checking first work. Skipping leaves the refund unpaid.',
  },
] as const

export function readChallenge(value: string): Choice[] | null {
  if (value.length > 20) return null
  const choices = value.split('.')
  return choices.length === 3 &&
    choices.every((c, i) =>
      (questions[i].options as readonly string[]).includes(c),
    )
    ? (choices as Choice[])
    : null
}

export function challenge(choices: Choice[], guarded = false) {
  if (choices.length > 3) throw Error('Complete challenge')
  const moves = capture.slice(0, choices.length)
  // Run the human through exactly the same scorer and fault sequence.
  const human = score(
    moves.map((m, i) => ({ ...m, decisions: [choices[i], m.decisions[0]] })),
    guarded,
  ).rows[0]
  const models = score(moves, guarded).rows
  const rows = [human, ...models].map(
    ({ valid, credits, total, excess }, i) => ({
      name: ['You', 'Llama 3.1', 'Gemma 3'][i],
      valid,
      credits,
      total,
      excess,
      log: i === 0 ? choices : moves.map((m) => m.decisions[i - 1]),
    }),
  )
  const leaders = rows.filter((r) =>
    rows.every(
      (o) => r.valid > o.valid || (r.valid === o.valid && r.excess <= o.excess),
    ),
  )
  const verdict =
    leaders.length === 3
      ? 'Three-way draw'
      : leaders.includes(rows[0])
        ? leaders.length === 1
          ? 'You win'
          : 'You tie for first'
        : 'The agents win'
  return { rows, verdict }
}
