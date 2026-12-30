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
