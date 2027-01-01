import { resolvePlan, importPlan, exportPlan } from './field.ts'
import { stockReport } from './inventory.ts'
import { parseTrace } from './trace.mjs'

export function isStock(input: string) {
  return input.startsWith('I1-') || input.startsWith('W1-')
}
export function resolveWorkflow(input: string) {
  if (typeof input !== 'string') throw Error('Invalid workflow')
  return isStock(input) ? stockReport(input) : resolvePlan(input)
}
export function workflowFile(code: string) {
  if (!isStock(code)) return exportPlan(code)
  const r = stockReport(code)
  return { ...r.suite, plan: r.code, readiness: r.result }
}
export function importWorkflow(source: string, stock: boolean) {
  if (source.length > 1048576) throw Error('Report too large')
  if (!stock) return importPlan(source)
  const data = JSON.parse(source)
  if (typeof data?.plan !== 'string' || !data.plan.startsWith('I1-'))
    throw Error('Expected an inventory plan')
  const report = stockReport(data.plan)
  if (
    data.version !== 1 ||
    !Array.isArray(data.cases) ||
    data.cases.length !== report.rows.length ||
    report.rows.some(
      ({ id, trace }, i) =>
        data.cases[i]?.id !== id ||
        JSON.stringify(parseTrace(JSON.stringify(data.cases[i]?.trace))) !==
          JSON.stringify(trace),
    )
  )
    throw Error('Inventory report does not match movements')
  return report.code
}
