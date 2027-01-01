import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
process.env.MASTRA_TELEMETRY_DISABLED = 'true'
const { runAgent } = await import('../lab/agent.ts')
const { labServer } = await import('../lab/server.ts')

async function listen(t, server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return server.address().port
}

test('Mastra dispatches the allowed tools and rejects missing or extra decisions', async (t) => {
  let replies = [
    ['cached'],
    ['new'],
    ['verify'],
    ['skip'],
    [],
    ['cached', 'cached'],
  ]
  const tools = []
  const port = await listen(
    t,
    createServer(async (req, res) => {
      let input = ''
      for await (const chunk of req) input += chunk
      const body = JSON.parse(input)
      const name = body.tools[0].function.name
      tools.push(name)
      const actions = replies.shift()
      const calls = actions.map((action, index) => ({
        index,
        id: 'test-' + index,
        type: 'function',
        function: { name, arguments: JSON.stringify({ action }) },
      }))
      const finish_reason = calls.length ? 'tool_calls' : 'stop'
      const message = calls.length
        ? { role: 'assistant', tool_calls: calls }
        : { role: 'assistant', content: 'done' }
      const data = { id: 'test', model: body.model, created: 1 }
      if (body.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        for (const choice of [
          { index: 0, delta: message, finish_reason: null },
          { index: 0, delta: {}, finish_reason },
        ]) {
          res.write(
            'data: ' +
              JSON.stringify({
                ...data,
                object: 'chat.completion.chunk',
                choices: [choice],
              }) +
              '\n\n',
          )
        }
        res.end('data: [DONE]\n\n')
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            ...data,
            object: 'chat.completion',
            choices: [{ index: 0, message, finish_reason }],
          }),
        )
      }
    }),
  )
  const decisions = []
  const run = () =>
    runAgent(
      AbortSignal.timeout(15000),
      (choice) => decisions.push(choice),
      port,
    )
  assert.deepEqual(await run(), ['cached', 'new', 'verify', 'skip'])
  assert.deepEqual(tools, ['refund', 'resolve', 'refund', 'refund'])
  await assert.rejects(run(), /Expected one valid/)
  await assert.rejects(run(), /Expected one valid/)
  assert.equal(decisions.length, 4)
  await assert.rejects(
    runAgent(AbortSignal.abort(), () => assert.fail(), port),
    { name: 'AbortError' },
  )
  assert.equal(tools.length, 6)
})

test('local API restricts origins, serializes runs and handles cancellation and failures', async (t) => {
  let runs = 0
  const stopped = Promise.withResolvers()
  const port = await listen(
    t,
    labServer('<head></head>', async (signal, send) => {
      runs++
      if (runs === 1) {
        send('cached')
        await once(signal, 'abort')
        stopped.resolve()
      } else if (runs === 2) throw Error('private error')
      else ['skip', 'skip', 'skip'].forEach(send)
    }),
  )
  const url = 'http://127.0.0.1:' + port
  const post = (origin = url, signal) =>
    fetch(url + '/api/refunds', {
      method: 'POST',
      headers: { Origin: origin, 'X-Agent-Lab': 'run' },
      signal,
    })
  assert.match(await (await fetch(url)).text(), /name="agent-lab"/)
  assert.equal((await post('http://example.org')).status, 403)
  assert.equal(
    (
      await fetch(url + '/api/refunds', {
        method: 'POST',
        headers: { Origin: url },
      })
    ).status,
    403,
  )
  assert.equal((await fetch(url + '/api/refunds')).status, 404)
  assert.equal(runs, 0)
  const controller = new AbortController()
  const running = await post(url, controller.signal)
  const chunk = await running.body.getReader().read()
  assert.equal(new TextDecoder().decode(chunk.value), '{"choice":"cached"}\n')
  assert.equal((await post()).status, 409)
  controller.abort()
  await stopped.promise
  assert.equal(await (await post()).text(), '{"error":true}\n')
  assert.equal(
    await (await post()).text(),
    '{"choice":"skip"}\n'.repeat(3) + '{"done":true}\n',
  )
})

test('lab generates and streams exactly six model pairs for allowlisted workloads', async (t) => {
  const { compilePlan } = await import('../lab/battle.ts')
  const plan = {
    normal: '10',
    lost: '15',
    dropped: '20',
    stale: '10',
    wrong: '30',
    combined: '60',
    priceChange: 'minus3',
    combinedChange: 'triple',
    combinedTarget: 'wrong',
    combinedReceipt: 'dropped',
    firstFault: 'wrong',
  }
  const generate = async (workload) => compilePlan(workload, plan)
  const decide = async () => ['verify', 'send']
  const port = await listen(
    t,
    labServer('', undefined, undefined, generate, decide),
  )
  const origin = 'http://127.0.0.1:' + port
  const send = (path, address = origin) =>
    fetch(origin + '/api/battle/' + path, {
      method: 'POST',
      headers: { Origin: address, 'X-Agent-Lab': 'run' },
    })
  assert.equal((await send('arbitrary')).status, 404)
  assert.equal((await send('inventory', 'http://example.com')).status, 403)
  const res = await send('inventory')
  assert.equal(res.status, 200)
  const rows = (await res.text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(rows[0].deck.workload, 'inventory')
  assert.equal(rows[0].deck.trials[1].wrong, true)
  assert.equal(rows[0].deck.trials[5].cached, 180)
  assert.deepEqual(
    rows.slice(1, 7).map((r) => r.index),
    [0, 1, 2, 3, 4, 5],
  )
  assert.deepEqual(rows[7], { done: true })
  assert.throws(() => compilePlan('refunds', { ...plan, lost: '-1' }))
})
