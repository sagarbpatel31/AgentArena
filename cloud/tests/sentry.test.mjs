import test from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { notify, summary } from '../sentry.mjs'
import { preset } from '../../src/field.ts'

test('Sentry SDK sends one redacted event to a real local receiver', async () => {
  const events = []
  const receiver = createServer(async (req, res) => {
    let data = ''
    for await (const chunk of req) data += chunk
    events.push({
      url: req.url,
      body: data,
      method: req.method,
      type: req.headers['content-type'],
    })
    res.writeHead(200).end('{}')
  })
  receiver.listen(0, '127.0.0.1')
  await once(receiver, 'listening')
  try {
    const dsn = 'http://test@127.0.0.1:' + receiver.address().port + '/71'
    assert.equal(await notify(preset('atomic'), dsn), false)
    assert.equal(await notify(preset('refresh'), dsn), true)
    assert.equal(events.length, 1)
    const [{ url, body, method, type }] = events
    assert.equal(method, 'POST')
    assert.equal(type, 'application/x-sentry-envelope')
    assert.match(url, /^\/api\/71\/envelope\//)
    const [header, item, event] = body
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
    assert.equal(header.event_id, event.event_id)
    assert.equal(item.type, 'event')
    assert.deepEqual(event.extra, { passed: 9, total: 12, counts: { race: 3 } })
    assert.doesNotMatch(
      body,
      /Worker-|F2-|quote|requestId|R-81|recipient|test@/,
    )
  } finally {
    receiver.close()
  }
})
test('no silent transmission on disabled config or unsupported input, no credential leaks', async () => {
  const bad = () => {
    throw Error('secret')
  }
  assert.equal(await notify(preset('send'), '', bad), false)
  assert.throws(() => summary('malformed'))
  await assert.rejects(
    notify(preset('send'), 'https://a@invalid.test/12', bad),
    /Invalid Sentry/,
  )
  const dsn = 'https://a@o1.ingest.us.sentry.io/123'
  await assert.rejects(notify(preset('send'), dsn, bad), {
    message: 'Sentry connection failed',
  })
  await assert.rejects(
    notify(preset('send'), dsn, async () => new Response('', { status: 429 })),
    /429/,
  )
})
