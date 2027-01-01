import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { testAgent } from '../sdk/runner.mjs'
const [file, ...options] = process.argv.slice(2)
if (!file || !/[.](mjs|py)$/.test(file))
  throw Error('Pass a trusted .mjs or .py agent file')
const path = resolve(file)
const decide = file.endsWith('.py')
  ? (input) =>
      JSON.parse(
        execFileSync('python3', [path], {
          input: JSON.stringify(input),
          encoding: 'utf8',
          timeout: 30000,
          maxBuffer: 16384,
        }),
      )
  : (await import(pathToFileURL(path).href)).default
const report = await testAgent(
  decide,
  options.find((x) => !x.startsWith('--')),
  options.includes('--inventory') ? 'inventory' : 'refunds',
)
console.log(JSON.stringify(report, null, 2))
if (options.includes('--strict') && report.readiness.failed.length)
  process.exitCode = 1
