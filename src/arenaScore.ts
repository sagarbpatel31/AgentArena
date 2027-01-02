import { inspect, faultCount } from './breaker.ts'

export function arenaScore(rule: string, rounds: number[]) {
  if (
    new Set(rounds).size !== rounds.length ||
    rounds.some((i) => !Number.isInteger(i) || i < 0 || i >= faultCount)
  )
    throw Error('Invalid rounds')
  const original = inspect(rule)
  const challenger = inspect(rule.slice(0, 3) + '333')
  const scores = [original, challenger].map(
    (r) => rounds.filter((i) => r.faults[i].passed).length,
  )
  return {
    rule,
    challenger: challenger.rule,
    rounds,
    scores,
    complete: rounds.length === faultCount,
  }
}
export type ArenaState = ReturnType<typeof arenaScore>
