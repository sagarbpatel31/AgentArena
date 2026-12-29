import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { checkSandbox } from '../judge/check.mjs'

test('sandbox adapter checks all results and requests deletion after success or failure', async () => {
  for (const failure of [false, true]) {
    let deleted = false
    const client = {
      create: async (options) => {
        assert.equal(options.ephemeral, true)
        assert.equal(options.networkBlockAll, true)
        assert.equal(options.ttlMinutes, 5)
        return {
          process: {
            codeRun: async (code) => ({
              exitCode: failure ? 1 : 0,
              result: execFileSync('python3', ['-c', code], {
                encoding: 'utf8',
              }),
            }),
          },
          delete: async () => {
            deleted = true
          },
        }
      },
    }
    if (failure) await assert.rejects(checkSandbox(client), /judge failed/)
    else assert.equal(await checkSandbox(client), 108)
    assert.ok(deleted)
  }
})
