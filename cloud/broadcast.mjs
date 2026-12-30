// Run exactly one public duel. Only operator machines can start one.
// No prompts, endpoint names or model IDs come from the audience.
import { ConvexHttpClient } from 'convex/browser'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import { enableProxy } from './network.mjs'
import { replayCode } from '../src/duel.ts'
import { playRound } from './lab/duel.ts'

const cfg = parseEnv(
  readFileSync(process.argv[2] || 'cloud/.env.convex', 'utf8'),
)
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
const control = crypto.randomUUID()
const controller = new AbortController()
for (const name of ['SIGINT', 'SIGTERM'])
  process.once(name, () => controller.abort())
const { signal } = controller
let room
try {
  const { id, voteMs } = await admin.mutation('matches:beginBroadcast', {
    control,
  })
  room = { control, id }
  console.log(
    'Broadcast started',
    local ? 'on loopback' : url.replace('.cloud', '.site/') + '#live',
  )
  const moves = []
  async function run(round) {
    signal.throwIfAborted()
    console.log('Running', round)
    const move = await playRound(
      round,
      AbortSignal.any([signal, AbortSignal.timeout(150000)]),
    )
    signal.throwIfAborted()
    await host.mutation('matches:append', { ...room, move })
    moves.push(move)
    console.log('Published', move.round, move.decisions)
  }
  await run('timeout')
  console.log('Voting open for', voteMs / 1000, 'seconds')
  await sleep(voteMs, undefined, { signal })
  const stale = await host.mutation('matches:lock', { ...room, fallback: true })
  await run(stale ? 'stale' : 'fresh')
  await run('final')
  const channel = await host.query('matches:channel', {})
  if (channel.latest?.code !== replayCode(moves))
    throw Error('Archive mismatch')
  console.log('Replay verified', channel.latest)
} catch (error) {
  console.error(
    signal.aborted
      ? 'Broadcast cancelled'
      : 'Broadcast failed. ' +
          (String(error).includes('already active')
            ? 'Another run is active.'
            : 'Check the deployment, connection and both Ollama models.'),
  )
  process.exitCode = 1
} finally {
  if (room) {
    try {
      await host.mutation('matches:stop', room)
    } catch {
      console.error(
        'Room cleanup failed. Convex expires the room within ten minutes.',
      )
      process.exitCode = 1
    }
  }
}
