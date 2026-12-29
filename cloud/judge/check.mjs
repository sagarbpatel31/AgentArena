import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { score } from '../../src/duel.ts'
import { actions, retries } from '../../src/lab.ts'
import { Daytona } from '@daytona/sdk'

const file = fileURLToPath(new URL('./check.py', import.meta.url))
export function validate(output) {
  const expected = []
  for (const stale of [false, true])
    for (const retry of retries)
      for (const second of actions)
        for (const third of actions)
          for (const guard of [false, true]) {
            const {
              rows: [row],
            } = score(
              [
                { round: 'timeout', decisions: [retry, retry] },
                {
                  round: stale ? 'stale' : 'fresh',
                  decisions: [second, second],
                },
                { round: 'final', decisions: [third, third] },
              ],
              guard,
            )
            expected.push([row.valid, row.excess, ...row.credits])
          }
  assert.deepEqual(JSON.parse(output), expected)
  return expected.length
}

export async function checkSandbox(client) {
  const box = await client.create(
    {
      language: 'python',
      ephemeral: true,
      autoStopInterval: 1,
      ttlMinutes: 5,
      networkBlockAll: true,
    },
    { timeout: 60 },
  )
  try {
    // The fixed Python program contains no user input, traces or credentials.
    const result = await box.process.codeRun(readFileSync(file, 'utf8'), {}, 30)
    if (result.exitCode !== 0) throw Error('Remote judge failed')
    return validate(result.result)
  } finally {
    await box.delete(60, true)
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--daytona') {
    if (!process.env.DAYTONA_API_KEY?.trim())
      throw Error(
        'Set DAYTONA_API_KEY in cloud/.env.daytona before running the remote judge.',
      )
    const daytona = new Daytona({
      apiKey: process.env.DAYTONA_API_KEY,
      otelEnabled: false,
    })
    try {
      const count = await checkSandbox(daytona.v0)
      console.log('Daytona verified', count, 'results. Sandbox deleted.')
    } catch {
      console.error(
        'Daytona verification or cleanup failed. Check the sandbox dashboard.',
      )
      process.exitCode = 1
    } finally {
      await daytona.close()
    }
  } else {
    console.log(
      'Local Python verified',
      validate(execFileSync('python3', [file], { encoding: 'utf8' })),
      'results.',
    )
  }
}
