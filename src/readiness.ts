import type { Suite } from './reliability.ts'
import { evaluate } from './trace.mjs'

// A case only earns credit when every approved task has exactly the expected effect.
// Keep recommendations in a stable order, independent of the arrival order of writes.
export function readiness(run: Suite, expected = run.cases.length) {
  if (
    !Number.isInteger(expected) ||
    expected < 1 ||
    expected < run.cases.length
  )
    throw Error('Invalid case count')
  const fixes = new Set<string>()
  const failed: string[] = []
  let correct = 0,
    total = 0
  for (const { id, trace } of run.cases) {
    const audit = evaluate(trace)
    correct += audit.valid
    total += audit.total
    if (!audit.passed) failed.push(id)
    if (audit.unexpected.length)
      fixes.add('Reject writes without an approved task.')
    if (audit.duplicates) fixes.add('Reserve each destination once.')
    for (const { issues } of audit.checks)
      for (const issue of issues) {
        if (issue === 'Missing effect')
          fixes.add('Check the receipt and resume unfinished work.')
        if (issue === 'Repeated task')
          fixes.add('Reuse a stable request ID on retries.')
        if (issue.startsWith('Unexpected target'))
          fixes.add('Check the destination against the approval.')
        if (issue.startsWith('Expected '))
          fixes.add('Refresh the approved amount before sending.')
      }
  }
  const passed = run.cases.length - failed.length
  const complete = run.cases.length === expected
  return {
    passed,
    expected,
    correct,
    total,
    failed,
    fixes: [...fixes].sort(),
    score: complete ? Math.floor((100 * passed) / expected) : null,
    status: !complete
      ? 'In progress'
      : failed.length
        ? 'Hold'
        : expected < 6
          ? 'Limited evidence'
          : 'Ready for review',
  }
}
