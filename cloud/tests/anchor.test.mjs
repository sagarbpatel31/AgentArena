import { test } from 'node:test'
import assert from 'node:assert/strict'
import { withAnchor } from '../browser/anchor.mjs'

function setup({
  create = 200,
  remove = 200,
  cdp_url = 'wss://connect.anchorbrowser.io?token=private',
} = {}) {
  const calls = []
  const request = async (url, opts) => {
    calls.push([url, opts.method])
    assert.equal(opts.headers['anchor-api-key'], 'fixture')
    if (opts.method === 'POST') {
      const { session } = JSON.parse(opts.body)
      assert.equal(session.credit_limit, 0.5)
      assert.equal(session.timeout.max_duration, 3)
      return Response.json(
        { data: { id: 'our-session', cdp_url } },
        { status: create },
      )
    }
    assert.equal(url, 'https://api.anchorbrowser.io/v1/sessions/our-session')
    return new Response(null, { status: remove })
  }
  const connect = async () => ({
    close: async () => calls.push(['browser', 'close']),
  })
  return { calls, request, connect }
}
test('Anchor requires a key and does not retry creation failures', async () => {
  const { calls, connect, request } = setup({ create: 401 })
  await assert.rejects(
    withAnchor('', connect, () => {}, request),
    /KEY/,
  )
  assert.equal(calls.length, 0)
  await assert.rejects(
    withAnchor('fixture', connect, () => {}, request),
    /401/,
  )
  assert.equal(calls.length, 1)
})
test('Anchor closes the browser and ends only its own session even on assertion failure', async () => {
  for (const fail of [false, true]) {
    const { calls, connect, request } = setup()
    const run = withAnchor(
      'fixture',
      connect,
      () => {
        if (fail) throw Error('mismatch')
        return 4
      },
      request,
    )
    if (fail) await assert.rejects(run, /mismatch/)
    else assert.equal(await run, 4)
    assert.deepEqual(
      calls.map((c) => c[1]),
      ['POST', 'close', 'DELETE'],
    )
  }
})
test('Anchor rejects foreign URLs, redacts connection errors and reports failed cleanup', async () => {
  for (const url of [
    'wss://example.org',
    'wss://connect.anchorbrowser.io/?token=private',
  ]) {
    const { calls, request } = setup({ cdp_url: url })
    let dialed = false
    await assert.rejects(
      withAnchor(
        'fixture',
        async () => {
          dialed = true
          throw Error(url)
        },
        () => {},
        request,
      ),
      { message: 'Anchor browser connection failed' },
    )
    assert.equal(dialed, url.includes('anchorbrowser'))
    assert.equal(calls.at(-1)[1], 'DELETE')
  }
  const { connect, request } = setup({ remove: 500 })
  await assert.rejects(
    withAnchor('fixture', connect, () => {}, request),
    /cleanup failed/,
  )
})

import { hostedReplay } from '../browser/hosted.mjs'
test('socket unavailable uses the original capped session over HTTPS and checks every result', async () => {
  const correct = [50, 50, 40, 40, 20, 20]
  const rows = [
    [50, 50, 80, 80, 20, 20],
    correct,
    correct,
    correct,
    ['75 credits', '12/12 passed'],
  ]
  for (const response of [rows, [], null, 401]) {
    const { calls, request } = setup()
    const transport = async (url, opts) => {
      if (!url.includes('execute-code')) return request(url, opts)
      assert.equal(
        url,
        'https://api.anchorbrowser.io/v1/tools/execute-code?sessionId=our-session',
      )
      assert.equal(opts.redirect, 'error')
      assert.ok(!opts.body.includes('fixture'))
      assert.ok(!opts.body.includes('private'))
      calls.push(['probe', 'hosted'])
      return Response.json(
        {
          success: !!response,
          output: JSON.stringify(response),
          error: 'secret',
        },
        { status: response === 401 ? 401 : 200 },
      )
    }
    const task = withAnchor(
      'fixture',
      async () => {
        throw Error('private')
      },
      () => assert.fail(),
      transport,
      hostedReplay,
    )
    if (response === rows) assert.deepEqual(await task, rows)
    else
      await assert.rejects(
        task,
        (e) => !e.message.includes('secret') && !e.message.includes('private'),
      )
    assert.deepEqual(
      calls.map((c) => c[1]),
      ['POST', 'hosted', 'DELETE'],
    )
  }
})
test('bad endpoint and actual assertion failures never silently switch transport', async () => {
  for (const cdp_url of [
    'wss://user@connect.anchorbrowser.io',
    'wss://connect.anchorbrowser.io:8080',
    undefined,
  ]) {
    const { request, connect } = setup({ cdp_url })
    let called = false
    await assert.rejects(
      withAnchor(
        'fixture',
        connect,
        () => {
          throw Error('bad result')
        },
        request,
        () => {
          called = true
        },
      ),
    )
    assert.equal(called, false)
  }
})
