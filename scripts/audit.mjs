import { readFileSync, statSync } from 'node:fs'
import { evaluate, parseTrace, limit } from '../src/trace.mjs'

try {
  const diagnoseMode = process.argv[2] === '--diagnose'
  const path = process.argv[diagnoseMode ? 3 : 2]
  if (!path)
    throw Error('Usage: npm run audit:trace -- [--diagnose] path/to/trace.json')
  const file = statSync(path)
  if (!file.isFile() || file.size > limit)
    throw Error('Use a regular JSON file up to 1 MiB.')
  const trace = parseTrace(readFileSync(path, 'utf8'))
  const result = diagnoseMode
    ? (await import('../src/diagnosis.ts')).diagnose(trace)
    : evaluate(trace)
  console.log(JSON.stringify(result, null, 2))
  // A projection never turns a failing observed run green in CI.
  process.exitCode = (
    diagnoseMode ? result.baseline.summary.passed : result.passed
  )
    ? 0
    : 1
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid input')
  process.exitCode = 2
}
