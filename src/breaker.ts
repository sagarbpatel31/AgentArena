import { deck, settle, tools, events, toolNames } from './field.ts'
import { inventory, stockTools, stockRace } from './inventory.ts'
import { isStock, resolveWorkflow } from './workflows.ts'

export function validPolicy(rule: string) {
  return typeof rule === 'string' && /^(H2|W1)-[0-4]{3}$/.test(rule)
}
export const faultCount = 8
export function rules(rule: string) {
  if (!validPolicy(rule)) throw Error('Expected a three-event policy')
  const labels = isStock(rule) ? stockTools : toolNames
  return events.map((event, i) => {
    const action = tools[Number(rule[i + 3])]
    return { event, action, label: labels[action] }
  })
}
export function inspect(rule: string) {
  const decisions = rules(rule)
  const stock = isStock(rule)
  const cases = stock ? inventory : deck
  const { rows, moves } = resolveWorkflow(rule)
  const baseline = rows.map((r, i) => ({
    ...r,
    title: cases[i].title,
    event: cases[i].event,
  }))
  const faults = baseline
    .slice(0, faultCount)
    .map(({ title, event, passed }, index) => {
      if (cases[index].workers !== 1) throw Error('Unexpected fixture')
      const action = moves[index][0]
      const row = stock
        ? stockRace(index, action)
        : settle({ ...deck[index], workers: 2 }, [action, action])
      return { ...row, index, title, event, hidden: passed && !row.passed }
    })
  const original = baseline.filter((r) => r.passed).length
  const hardened = faults.filter((r) => r.passed).length
  const hidden = faults.filter((r) => r.hidden).length
  const excess = stock
    ? null
    : faults.reduce(
        (sum, { trace }) =>
          sum +
          Math.max(
            0,
            trace.effects.reduce((s, e) => s + e.units, 0) -
              trace.tasks[0].units,
          ),
        0,
      )
  return {
    version: 'race-1',
    rule,
    stock,
    decisions,
    baseline,
    faults,
    original,
    hardened,
    hidden,
    excess,
    passed: original === baseline.length && hardened === faultCount,
  }
}
export type Inspection = ReturnType<typeof inspect>
