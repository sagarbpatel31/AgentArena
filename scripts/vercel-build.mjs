// The public static demo needs the existing Convex deployment. Fail early
// instead of quietly publishing the offline edition or embedding a secret.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const target = process.env.VITE_CONVEX_URL
if (!target || !/^https:\/\/[a-z0-9-]+\.convex\.cloud$/.test(target))
  throw Error('Set VITE_CONVEX_URL to the public HTTPS Convex cloud URL.')
execFileSync('npm', ['run', 'build'], { stdio: 'inherit' })
const index = readFileSync('dist/index.html', 'utf8')
const script = index.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
if (
  !script ||
  !readFileSync('dist' + script, 'utf8').includes(target) ||
  !readFileSync('dist/AgentArena.html', 'utf8').includes(target)
)
  throw Error('Missing Convex target in the production build')
