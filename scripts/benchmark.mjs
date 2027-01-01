import { simulate, toTrace } from '../src/engine.ts'

const cases = []
for (const scenario of ['refunds', 'airline']) {
  for (let i = 0; i < 8; i++) {
    const config = {
      scenario,
      recovery: true,
      timeout: !!(i & 1),
      stale: !!(i & 2),
      crash: !!(i & 4),
    }
    const ledger = simulate(config).at(-1).ledger
    cases.push({ id: scenario + '-' + i, trace: toTrace(ledger, scenario) })
  }
}
console.log(JSON.stringify({ version: 1, name: 'Simulator', cases }))
