import { readFile, stat, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseSuite, report, markdown } from '../src/reliability.ts'
import { limit } from '../src/trace.mjs'

async function load(path, label) {
  if ((await stat(path)).size > limit) throw Error('File exceeds 1 MiB.')
  return parseSuite(await readFile(path, 'utf8'), label)
}
try {
  const [base, candidate, ...flags] = process.argv.slice(2)
  const usage =
    'Usage: npm run regression -- baseline.json candidate.json [--strict] [--out directory]'
  if (
    !base ||
    !candidate ||
    base.startsWith('--') ||
    candidate.startsWith('--')
  )
    throw Error(usage)
  let strict = false,
    dir
  while (flags.length) {
    const flag = flags.shift()
    if (flag === '--strict') strict = true
    else if (flag === '--out' && !dir && flags[0] && !flags[0].startsWith('--'))
      dir = flags.shift()
    else throw Error(usage)
  }
  const result = report(
    await load(base, 'Baseline'),
    await load(candidate, 'Candidate'),
    strict,
  )
  const text = markdown(result)
  if (dir) {
    await mkdir(dir, { recursive: true })
    await writeFile(
      join(dir, 'report.json'),
      JSON.stringify(result, null, 2) + '\n',
    )
    await writeFile(join(dir, 'report.md'), text)
  }
  process.stdout.write(text)
  process.exitCode = result.blocked ? 1 : 0
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
