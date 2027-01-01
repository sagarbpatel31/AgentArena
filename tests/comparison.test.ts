import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  parseCapture,
  validateCapture,
  comparison,
  identity,
} from '../src/comparison.ts'
import { capture, hosted, ollama } from '../scripts/providers.mjs'
import { resolveWorkflow } from '../src/workflows.ts'
const directory = 'examples/providers/'
const records = readdirSync(directory)
  .filter((name) => name.endsWith('.json'))
  .map((name) => parseCapture(readFileSync(directory + name, 'utf8')))
test('paired captures replay the same case positions, timings and actual writes', () => {
  assert.ok(new Set(records.map((c) => c.model)).size >= 2)
  assert.equal(new Set(records.map(identity)).size, records.length)
  for (const c of records)
    for (const stock of [false, true]) {
      const run = c.runs[Number(stock)]
      const result = comparison(c, stock)
      const original = resolveWorkflow(run.code)
      assert.equal(result.cases.length, 12)
      assert.equal(result.passed, original.result.passed)
      assert.deepEqual(
        result.cases.flatMap((x) => x.timings),
        run.ms,
      )
      assert.deepEqual(
        result.cases.map((x) => x.actual.length),
        original.rows.map((r) => r.trace.effects.length),
      )
      assert.deepEqual(
        result.cases.map((x) => x.kind === 'Pass'),
        original.rows.map((r) => r.passed),
      )
    }
})
test('one paired run presents 32 independent observations and excludes the answers', async () => {
  const prompts: string[] = []
  const c = validateCapture(
    await capture('ollama', 'local', {
      decide(prompt: string) {
        prompts.push(prompt)
        return 'atomic'
      },
    }),
  )
  assert.equal(prompts.length, 32)
  assert.ok(prompts[16].includes('"sku":"A17"'))
  assert.ok(prompts[0].includes('"quote"'))
  assert.ok(
    prompts.every((p) => !/"(prior|expected|opening|goal|passed)":/.test(p)),
  )
  for (const stock of [false, true])
    assert.equal(comparison(c, stock).passed, 12)
  await assert.rejects(
    capture('ollama', 'local', {
      decide() {
        return 'other'
      },
    }),
  )
})
test('median uses the middle pair and user scores are ignored', () => {
  const c = structuredClone(records[0])
  c.runs[1].ms = Array.from({ length: 16 }, (_, i) => 16 - i)
  c.runs[1].code = 'I1-4444444444444444'
  const parsed = validateCapture({ ...c, passed: 12, score: 100 })
  assert.equal(comparison(parsed, true).median, 8.5)
  assert.equal(comparison(parsed, true).passed, 2)
  assert.equal(comparison(parsed, true).cases[0].kind, 'Missing')
  assert.equal(comparison(parsed, true).cases[2].kind, 'Pass')
  assert.equal('score' in parsed, false)
})
test('rejects partial runs, out-of-bounds timings, bad metadata and swapped decks', () => {
  const c = records[0]
  for (const patch of [
    { provider: 'constructor' },
    { model: '<x>' },
    { version: 'v1' },
    { started: 'today' },
    { runs: c.runs.slice(0, 1) },
    { runs: [...c.runs].reverse() },
  ])
    assert.throws(() => validateCapture({ ...c, ...patch }))
  for (const ms of [
    [],
    Array(16).fill(-1),
    Array(16).fill(0.5),
    Array(16).fill(300001),
    Array(16).fill(null),
  ])
    assert.throws(() =>
      validateCapture({ ...c, runs: [{ ...c.runs[0], ms }, c.runs[1]] }),
    )
  assert.throws(() => parseCapture(' '.repeat(32769)))
})
test('hosted calls require explicit credentials and restrict destinations, outputs and errors', async () => {
  for (const provider of ['openai', 'anthropic']) {
    const open = provider === 'openai'
    assert.throws(() => hosted(provider, 'model', ''))
    const runner = hosted(
      provider,
      'model',
      'fake-token',
      async (url, init) => {
        assert.equal(
          url,
          open
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://api.anthropic.com/v1/messages',
        )
        assert.equal(init.redirect, 'error')
        assert.equal(
          init.headers[open ? 'Authorization' : 'x-api-key'],
          open ? 'Bearer fake-token' : 'fake-token',
        )
        assert.ok(!init.body.includes('fake-token'))
        const body = JSON.parse(init.body)
        assert.equal(body.messages[0].content, 'test')
        assert.deepEqual(
          open
            ? body.response_format.json_schema.schema.properties.action.enum
            : body.tools[0].input_schema.properties.action.enum,
          ['send', 'lookup', 'refresh', 'atomic', 'skip'],
        )
        return Response.json(
          open
            ? { choices: [{ message: { content: '{"action":"lookup"}' } }] }
            : {
                content: [
                  {
                    type: 'tool_use',
                    name: 'decision',
                    input: { action: 'lookup' },
                  },
                ],
              },
        )
      },
    )
    assert.equal(await runner.decide('test'), 'lookup')
    await assert.rejects(
      hosted(
        provider,
        'model',
        'secret',
        async () => new Response('secret', { status: 401 }),
      ).decide('test'),
      { message: provider + ' returned HTTP 401' },
    )
    await assert.rejects(
      hosted(provider, 'model', 'secret', async () => Response.json({})).decide(
        'test',
      ),
      /valid tool/,
    )
  }
  assert.throws(() => hosted('https://example.org', 'model', 'secret'))
  const local = ollama('local', async (url, init) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.equal(init.redirect, 'error')
    return Response.json({ message: { content: '{"action":"refresh"}' } })
  })
  assert.equal(await local.decide('test'), 'refresh')
})

test('paid CLI stops before setup or network calls without explicit opt-in', async () => {
  const { spawnSync } = await import('node:child_process')
  for (const provider of ['openai', 'anthropic']) {
    const result = spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        'scripts/compare.mjs',
        provider,
        'model',
        'test-results/should-not-exist.json',
      ],
      { encoding: 'utf8', env: {} },
    )
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Add --allow-paid/)
  }
})
