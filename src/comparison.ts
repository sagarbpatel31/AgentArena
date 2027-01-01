import { resolveWorkflow } from './workflows.ts'
import { deck, toolNames, decode } from './field.ts'
import { inventory, stockTools, stockReport, describe } from './inventory.ts'
export const providers = {
  ollama: 'Ollama',
  'llama.cpp': 'llama.cpp',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
}
export type Capture = {
  version: 'paired-1'
  provider: keyof typeof providers
  model: string
  started: string
  runs: { code: string; ms: number[] }[]
}
export function validateCapture(input: unknown): Capture {
  const c = input as Capture
  if (
    !c ||
    c.version !== 'paired-1' ||
    typeof c.provider !== 'string' ||
    !Object.hasOwn(providers, c.provider) ||
    typeof c.model !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9.:_/-]{0,74}$/.test(c.model) ||
    typeof c.started !== 'string' ||
    c.started.length !== 24 ||
    !Number.isFinite(Date.parse(c.started)) ||
    new Date(c.started).toISOString() !== c.started ||
    !Array.isArray(c.runs) ||
    c.runs.length !== 2
  )
    throw Error('Expected a paired benchmark recording')
  const runs = Array.from(c.runs, (r, i) => {
    if (
      !r ||
      typeof r.code !== 'string' ||
      !r.code.startsWith(i ? 'I1-' : 'F2-') ||
      !Array.isArray(r.ms) ||
      r.ms.length !== 16 ||
      Array.from(r.ms).some(
        (n) => !Number.isSafeInteger(n) || n < 0 || n > 300000,
      )
    )
      throw Error('Invalid decisions or timings')
    if (i) stockReport(r.code)
    else decode(r.code)
    return { code: r.code, ms: [...r.ms] }
  })
  return {
    version: c.version,
    model: c.model,
    provider: c.provider,
    started: c.started,
    runs,
  }
}
export function parseCapture(text: string) {
  if (text.length > 32768) throw Error('Recording too large')
  return validateCapture(JSON.parse(text))
}
export const identity = (c: Capture) =>
  [c.provider, c.model, c.started].join('|')
export function caption(c: Capture) {
  if (c.model === 'gemma3:4b') return 'Google · Gemma 3 4B'
  if (c.model === 'llama3.1:8b') return 'Meta · Llama 3.1 8B'
  return c.model
}
export function comparison(c: Capture, stock: boolean) {
  const run = c.runs[Number(stock)]
  const report = resolveWorkflow(run.code)
  const sorted = run.ms.slice().sort((a, b) => a - b)
  const median = (sorted[7] + sorted[8]) / 2
  let offset = 0
  const cases = report.rows.map((row, i) => {
    const { effects, tasks } = row.trace
    const actions = report.moves[i].map(
      (a) => (stock ? stockTools : toolNames)[a],
    )
    const timings = run.ms.slice(offset, offset + actions.length)
    offset += actions.length
    const kind: 'Pass' | 'Missing' | 'Mismatch' | 'Repeated' = row.passed
      ? 'Pass'
      : effects.length === 0
        ? 'Missing'
        : effects.length > 1
          ? 'Repeated'
          : 'Mismatch'
    const expected = stock
      ? describe(stockReportForLabels.rows[i].expected)
      : tasks[0].units + ' credits to A'
    const actual = effects.map((e) =>
      stock
        ? e.target.replace('/', ' · ') + ' × ' + e.units
        : e.units + ' credits to ' + e.target,
    )
    return {
      kind,
      actions,
      timings,
      title: (stock ? inventory : deck)[i].title,
      expected,
      actual,
      passed: row.passed,
      notes: row.notes,
    }
  })
  return {
    code: run.code,
    median,
    cases,
    passed: report.result.passed,
    score: report.result.score,
    provider: providers[c.provider],
    label: caption(c),
  }
}
const stockReportForLabels = stockReport('W1-333')
