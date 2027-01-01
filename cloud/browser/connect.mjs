import { chromium } from 'playwright'
import { once } from 'node:events'
import makeAgent from 'https-proxy-agent'
import WS from 'ws'

// Playwright's CDP socket doesn't read HTTPS_PROXY. Use its transport interface
// on managed networks, keeping the signed URL out of diagnostics.
export async function connect(url, opts) {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY
  if (!proxy) return chromium.connectOverCDP(url, opts)
  const socket = new WS(url, {
    agent: makeAgent(proxy),
    handshakeTimeout: opts.timeout,
    followRedirects: false,
  })
  const transport = {
    send(message) {
      socket.send(JSON.stringify(message))
    },
    close() {
      socket.close()
    },
  }
  socket.on('error', () => socket.terminate())
  socket.on('close', () => transport.onclose?.())
  socket.on('message', (raw) => {
    try {
      transport.onmessage?.(JSON.parse(raw.toString()))
    } catch {
      socket.terminate()
    }
  })
  try {
    await once(socket, 'open')
    return await chromium.connectOverCDP(transport, opts)
  } catch (err) {
    const status = /Unexpected server response: (\d{3})/.exec(err.message)?.[1]
    const category = status
      ? 'HTTP ' + status
      : /timeout|timed out/i.test(err.message)
        ? 'timeout'
        : socket.readyState === WS.OPEN
          ? 'playwright'
          : 'transport'
    console.error('Anchor socket unavailable (' + category + ').')
    socket.terminate()
    throw Error('CDP connection failed')
  }
}
