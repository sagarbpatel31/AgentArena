// Only this Node process receives the API key. Keep signed browser URLs out of logs.
const endpoint = 'https://api.anchorbrowser.io/v1/sessions'
export async function withAnchor(key, connect, run, request = fetch, fallback) {
  if (!key?.trim())
    throw Error('Set ANCHORBROWSER_API_KEY in cloud/.env.anchor')
  const headers = { 'anchor-api-key': key, 'content-type': 'application/json' }
  const options = { headers, redirect: 'error' }
  const response = await request(endpoint, {
    ...options,
    method: 'POST',
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      session: {
        credit_limit: 0.5,
        timeout: { max_duration: 3, idle_timeout: 1 },
      },
    }),
  })
  if (!response.ok)
    throw Error('Anchor creation failed, HTTP ' + response.status)
  const { data } = await response.json()
  if (!/^[a-zA-Z0-9_-]+$/.test(data?.id ?? ''))
    throw Error('Missing Anchor ID. Check active sessions.')
  let browser
  try {
    try {
      const url = new URL(data.cdp_url)
      if (
        url.protocol !== 'wss:' ||
        url.username ||
        url.password ||
        (url.port && url.port !== '443') ||
        !url.hostname.endsWith('.anchorbrowser.io')
      )
        throw Error()
    } catch {
      throw Error('Anchor browser connection failed')
    }
    try {
      browser = await connect(data.cdp_url, { timeout: 15000 })
    } catch {
      // No second create. Use Anchor's HTTP execution API for this session only.
      if (fallback) return await fallback(request, options, data.id)
      throw Error('Anchor browser connection failed')
    }
    return await run(browser)
  } finally {
    try {
      await browser?.close()
    } finally {
      const ended = await request(endpoint + '/' + data.id, {
        ...options,
        method: 'DELETE',
        signal: AbortSignal.timeout(15000),
      })
      if (!ended.ok && ended.status !== 404)
        throw Error('Anchor cleanup failed. Check active sessions.')
    }
  }
}
