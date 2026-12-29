import { createServer } from 'node:http'
import { playRound } from './duel.ts'
import { rounds, type Round } from '../../src/duel.ts'
import { runAgent } from './agent.ts'

// Loopback only. No request can change the prompt, model, tool set or destination.
export function labServer(html: string, run = runAgent, play = playRound) {
  let busy = false
  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (req.headers.host !== host) return res.writeHead(403).end()
    if (req.url === '/' && req.method === 'GET') {
      return res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(
          html.replace(
            '</head>',
            '<meta name="agent-lab" content="local"></head>',
          ),
        )
    }
    const round = req.url?.startsWith('/api/match/')
      ? req.url.slice('/api/match/'.length)
      : ''
    const match = Object.hasOwn(rounds, round)
    if ((!match && req.url !== '/api/refunds') || req.method !== 'POST')
      return res.writeHead(404).end()
    if (
      req.headers.origin !== 'http://' + host ||
      req.headers['x-agent-lab'] !== 'run'
    )
      return res.writeHead(403).end()
    if (busy) return res.writeHead(409).end()
    busy = true
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    res.writeHead(200, {
      'Content-Type': match ? 'application/json' : 'application/x-ndjson',
    })
    res.flushHeaders()
    const send = (event: object) => res.write(JSON.stringify(event) + '\n')
    try {
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(150000),
      ])
      if (match) {
        send(await play(round as Round, signal))
        return
      }
      await run(signal, (choice) => send({ choice }))
      send({ done: true })
    } catch {
      if (!res.destroyed) send({ error: true })
    } finally {
      busy = false
      res.end()
    }
  })
}
