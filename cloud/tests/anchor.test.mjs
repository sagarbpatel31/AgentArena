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

import { nativeProbe, screens, verifyText } from '../browser/native.mjs'
test('Anchor native controls recover the same session and fail closed on mismatched evidence', async () => {
  for (const mode of ['pass', 'wrong', 'invalid', 'denied']) {
    const { calls, request } = setup()
    let ended = false,
      reads = 0
    const image = Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      Buffer.alloc(3100),
    ])
    const transport = async (url, opts) => {
      if (url.endsWith('/sessions') || opts.method === 'DELETE')
        return request(url, opts)
      assert.ok(
        url.startsWith('https://api.anchorbrowser.io/v1/sessions/our-session/'),
      )
      assert.equal(opts.redirect, 'error')
      if (url.endsWith('/screenshot')) {
        if (mode === 'denied') return new Response('private', { status: 403 })
        return new Response(mode === 'invalid' ? 'private' : image)
      }
      if (url.endsWith('/goto'))
        assert.ok(
          JSON.parse(opts.body).url.startsWith(
            'https://polished-fly-694.convex.site/#',
          ),
        )
      else assert.ok(url.endsWith('/mouse/click'))
      return Response.json({})
    }
    const worker = async () => ({
      recognize: async () => ({
        data: {
          text:
            mode === 'wrong' ? 'private' : screens[reads++].expected.join(' '),
        },
      }),
      terminate: async () => {
        ended = true
      },
    })
    const task = withAnchor(
      'fixture',
      async () => {
        throw Error('private')
      },
      () => assert.fail(),
      transport,
      (...args) =>
        nativeProbe(
          ...args,
          async () => {},
          async () => {},
          worker,
        ),
    )
    if (mode === 'pass') assert.equal((await task).length, 4)
    else await assert.rejects(task, (e) => !e.message.includes('private'))
    assert.equal(ended, true)
    assert.deepEqual(
      calls.map((c) => c[1]),
      ['POST', 'DELETE'],
    )
  }
  assert.equal(
    verifyText('150 credits 9/12 passed', screens[3].expected),
    false,
  )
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

test('OCR accepts joined words but rejects different credit totals and scores', () => {
  assert.equal(
    verifyText('Supportagent  6/12 passed', screens[1].expected),
    true,
  )
  assert.equal(
    verifyText('Supportagent  16/12 passed', screens[1].expected),
    false,
  )
  assert.equal(
    verifyText('Two workers 175 credits 12/12 passed', screens[3].expected),
    false,
  )
})
