import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import {
  actions as battleActions,
  outcome,
  validateDeck,
} from '../../src/battle.ts'
import { protect } from '../../src/incident.ts'
import { evaluate } from '../../src/trace.mjs'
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
  const { deck } = JSON.parse(
    readFileSync(
      new URL('../../examples/refund-incident.json', import.meta.url),
      'utf8',
    ),
  )
  const trials = validateDeck(deck).trials.slice()
  for (const cached of [5, 10, 20])
    for (const wrong of [false, true])
      for (const receipt of ['none', 'lost', 'dropped'])
        trials.push({ units: 10, cached, wrong, receipt })
  const ledger = []
  for (const trial of trials)
    for (const action of battleActions)
      for (let mask = 0; mask < 4; mask++) {
        const trace = outcome(
          { workload: 'refunds', trials: [trial] },
          0,
          protect(action, mask),
        )
        ledger.push([
          Number(evaluate(trace).passed),
          trace.effects.map((e) => [e.target.at(-1), e.units]),
        ])
      }
  assert.deepEqual(JSON.parse(output), [expected, ledger])
  return expected.length + ledger.length
}

export async function checkSandbox(client) {
  const code = readFileSync(file, 'utf8')
  let box
  try {
    box = await client.create('python-3.12-slim', {
      persistent: false,
      waitSeconds: 60,
      createTimeoutSeconds: 45,
      networkPolicy: { blockAll: true },
      lifecyclePolicy: {
        idleExpirySeconds: 60,
        onIdleTimeout: 'delete',
        timeoutSeconds: 300,
        onTimeout: 'delete',
      },
    })
  } catch (error) {
    // Daytona can accept a create and report a terminal boot error with its ID.
    if (error.operation === 'create' && error.sandboxId) {
      await client.delete(error.sandboxId, { timeoutSeconds: 60 })
    }
    throw error
  }
  try {
    // Only the fixed Python checker goes to the sandbox. Never interpolate shell input.
    const result = await box.exec(
      { argv: ['python3', '-c', code] },
      {
        executionTimeoutSeconds: 30,
        timeoutSeconds: 45,
      },
    )
    if (result.exitCode !== 0) throw Error('Remote judge failed')
    return validate(result.stdout)
  } finally {
    await box.delete({ timeoutSeconds: 60 })
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--daytona') {
    if (!process.env.DAYTONA_API_KEY?.trim())
      throw Error(
        'Set DAYTONA_API_KEY in cloud/.env.daytona before running the remote judge.',
      )
    const daytona = new Daytona({
      apiKey: process.env.DAYTONA_API_KEY.trim(),
      events: { enabled: false },
      otelEnabled: false,
    })
    try {
      const count = await checkSandbox(daytona.v2)
      console.log('Daytona verified', count, 'results. Sandbox deleted.')
    } catch (error) {
      // Suppress request headers, logs and keys in CLI output.
      const status = Number.isInteger(error.statusCode)
        ? ' (HTTP ' + error.statusCode + ')'
        : ''
      console.error(
        'Daytona v2 verification or cleanup failed' +
          status +
          '. Check the sandbox dashboard.',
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
