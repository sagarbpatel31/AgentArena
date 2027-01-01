import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { checkSandbox } from '../judge/check.mjs'

for (const outcome of [
  'pass',
  'process error',
  'malformed output',
  'mismatch',
  'transport error',
  'delete error',
]) {
  test('Daytona v2 judge cleans up after ' + outcome, async () => {
    let deleted = 0
    const client = {
      create: async (image, opts) => {
        assert.equal(image, 'python-3.12-slim')
        assert.equal(opts.persistent, false)
        assert.deepEqual(opts.networkPolicy, { blockAll: true })
        assert.deepEqual(opts.lifecyclePolicy, {
          idleExpirySeconds: 60,
          onIdleTimeout: 'delete',
          timeoutSeconds: 300,
          onTimeout: 'delete',
        })
        return {
          exec: async ({ argv }, options) => {
            assert.equal(options.executionTimeoutSeconds, 30)
            assert.deepEqual(argv.slice(0, 2), ['python3', '-c'])
            if (outcome === 'transport error') throw Error('disconnect')
            const result = execFileSync(argv[0], argv.slice(1), {
              encoding: 'utf8',
            })
            return {
              exitCode: outcome === 'process error' ? 1 : 0,
              stdout:
                outcome === 'malformed output'
                  ? '?'
                  : outcome === 'mismatch'
                    ? '[]'
                    : result,
            }
          },
          delete: async (opts) => {
            assert.equal(opts.timeoutSeconds, 60)
            deleted++
            if (outcome === 'delete error') throw Error('cleanup failed')
          },
        }
      },
    }
    if (outcome === 'pass') assert.equal(await checkSandbox(client), 588)
    else await assert.rejects(checkSandbox(client))
    assert.equal(deleted, 1)
  })
}

test('accepted creation that fails to boot cleans up only the assigned sandbox', async () => {
  const deleted = []
  const client = {
    create: async () => {
      throw Object.assign(Error('boot failed'), {
        operation: 'create',
        sandboxId: 'assigned',
      })
    },
    delete: async (id) => deleted.push(id),
  }
  await assert.rejects(checkSandbox(client), /boot failed/)
  assert.deepEqual(deleted, ['assigned'])
})
