import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { internal } from './_generated/api'

const http = httpRouter()
http.route({
  path: '/',
  method: 'GET',
  handler: httpAction(async (ctx) => {
    const id = await ctx.runQuery(internal.site.current, {})
    const html = id && (await ctx.storage.get(id))
    if (!html) return new Response('Site build unavailable', { status: 503 })
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
      },
    })
  }),
})
export default http
