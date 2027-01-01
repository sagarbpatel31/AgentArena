import { ConvexHttpClient } from 'convex/browser'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { enableProxy } from './network.mjs'
export function operator(file = 'cloud/.env.convex') {
  const cfg = parseEnv(readFileSync(file, 'utf8'))
  const dev = /^dev:([a-z0-9-]+)\|\S+$/.exec(cfg.CONVEX_DEPLOY_KEY ?? '')
  const local = cfg.CONVEX_SELF_HOSTED_URL
  if (
    local
      ? !/^http:\/\/127\.0\.0\.1:\d+$/.test(local) ||
        !cfg.CONVEX_SELF_HOSTED_ADMIN_KEY ||
        cfg.CONVEX_DEPLOY_KEY
      : !dev
  )
    throw Error('Use a dedicated dev deployment or a loopback server')
  const url = local || 'https://' + dev[1] + '.convex.cloud'
  if (!local) enableProxy()
  const client = () =>
    new ConvexHttpClient(url, {
      logger: false,
      fetch: (target, init) =>
        fetch(target, {
          ...init,
          redirect: 'error',
          signal: AbortSignal.timeout(25000),
        }),
    })
  const admin = client()
  admin.setAdminAuth(
    local ? cfg.CONVEX_SELF_HOSTED_ADMIN_KEY : cfg.CONVEX_DEPLOY_KEY,
  )
  const host = client()
  return { admin, host, local, url }
}
