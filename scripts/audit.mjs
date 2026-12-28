import {readFileSync,statSync} from 'node:fs'
import {evaluate,parseTrace,limit} from '../src/trace.mjs'

try {
  const path = process.argv[2]
  if (!path) throw Error('Usage: npm run audit:trace -- path/to/trace.json')
  const file = statSync(path)
  if (!file.isFile() || file.size > limit) throw Error('Use a regular JSON file up to 1 MiB.')
  const result = evaluate(parseTrace(readFileSync(path,'utf8')))
  console.log(JSON.stringify(result,null,2))
  process.exitCode = result.passed ? 0 : 1
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid input')
  process.exitCode = 2
}
