// Explicit demo deployment. Never run from build, install, CI, or the browser.
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { resolve } from 'node:path'
import { enableProxy } from '../cloud/network.mjs'

const file = resolve(process.argv[2] || 'cloud/.env.convex')
if (!existsSync(file))
  throw Error(
    'Supply a dedicated Convex dev key in cloud/.env.convex or pass a loopback env file.',
  )
const config = parseEnv(readFileSync(file, 'utf8'))
const local = config.CONVEX_SELF_HOSTED_URL
const deployKey = config.CONVEX_DEPLOY_KEY
const dev = /^dev:([a-z0-9-]+)\|\S+$/.exec(deployKey ?? '')
if (
  local
    ? !/^http:\/\/127\.0\.0\.1:\d+$/.test(local) ||
      !config.CONVEX_SELF_HOSTED_ADMIN_KEY ||
      deployKey
    : !dev
)
  throw Error('Use a dedicated dev deployment key or loopback server only.')
const target = local || 'https://' + dev[1] + '.convex.cloud'
if (!local) enableProxy()
const cliEnv = {
  ...(!local && {
    HTTPS_PROXY: process.env.HTTPS_PROXY,
    HTTP_PROXY: process.env.HTTP_PROXY,
    NO_PROXY: process.env.NO_PROXY,
    NODE_EXTRA_CA_CERTS: process.env.NODE_EXTRA_CA_CERTS,
  }),
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  CI: 'true',
  CONVEX_NO_ANALYTICS: '1',
  CONVEX_DEPLOYMENT: '',
  ...(local
    ? {
        CONVEX_SELF_HOSTED_URL: local,
        CONVEX_SELF_HOSTED_ADMIN_KEY: config.CONVEX_SELF_HOSTED_ADMIN_KEY,
      }
    : { CONVEX_DEPLOY_KEY: deployKey }),
}
function convex(args, quiet = false) {
  return execFileSync('node_modules/.bin/convex', args, {
    cwd: 'cloud',
    env: cliEnv,
    encoding: 'utf8',
    stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit'],
  })
}
console.log('Building demo for', target)
// Build without admin credentials and fail before touching the deployment.
execFileSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  env: {
    HOME: process.env.HOME,
    PATH: process.env.PATH,
    VITE_CONVEX_URL: target,
    npm_config_cache: process.env.npm_config_cache,
  },
})
const page = readFileSync('dist/AgentArena.html', 'utf8')
if (deployKey && page.includes(deployKey))
  throw Error('Unexpected credentials in build')
if (!page.includes(target) || Buffer.byteLength(page) > 1_000_000)
  throw Error('Unexpected frontend build')
convex(['deploy', '--yes', '--typecheck', 'enable', '--env-file', file])
const { cloud, site, upload } = JSON.parse(
  convex(['run', 'site:prepare'], true),
)
if (cloud !== target || new URL(upload).origin !== target)
  throw Error('Unexpected storage target')
const uploaded = await fetch(upload, {
  method: 'POST',
  headers: { 'Content-Type': 'text/html' },
  body: page,
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
})
if (!uploaded.ok) throw Error('Upload failed, HTTP ' + uploaded.status)
const { storageId } = await uploaded.json()
convex(['run', 'site:activate', JSON.stringify({ id: storageId })], true)
const result = await fetch(site, {
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
})
if (
  !result.ok ||
  !result.headers.get('content-type')?.startsWith('text/html') ||
  (await result.text()) !== page
)
  throw Error('Published page verification failed')
console.log('Verified demo at', site)
