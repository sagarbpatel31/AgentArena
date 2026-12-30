import { useEffect, useState } from 'react'
import { makeFunctionReference } from 'convex/server'
import { ArrowUpRight, Users } from 'lucide-react'
import { client } from './Live'
import { type Move, readReplay, score } from './duel'

export const online = !!import.meta.env.VITE_CONVEX_URL
export const names = ['Llama 3.1', 'Gemma 3']
export type Host = { id: string; control: string }
type Poll = { stale: number; fresh: number; locked: boolean | null }
type Snapshot = {
  moves: Move[]
  recorded: boolean
  raw: ReturnType<typeof score>
  guarded: ReturnType<typeof score>
  poll: Poll
  pollEndsAt: number | null
}
type Totals = {
  count: number
  wins: number[]
  correct: number[]
  guarded: number[]
  recent: string[]
}
const watch = makeFunctionReference<'query', { id: string }, Snapshot | null>(
  'matches:watch',
)
const vote = makeFunctionReference<
  'mutation',
  { id: string; token: string; stale: boolean },
  null
>('matches:vote')
const rankings = makeFunctionReference<
  'query',
  { recorded: boolean },
  Totals | null
>('matches:rankings')
export const lock = makeFunctionReference<
  'mutation',
  Host & { fallback: boolean },
  boolean
>('matches:lock')
export const publish = makeFunctionReference<'mutation', Host, string>(
  'matches:publish',
)

export type Archive = {
  code: string
  started: number
  finished: number
  stale: number
  fresh: number
}
type Channel = { active: string | null; latest: Archive | null }
const channel = makeFunctionReference<'query', Record<string, never>, Channel>(
  'matches:channel',
)
export function useChannel() {
  const [data, setData] = useState<Channel | null | undefined>(
    online ? undefined : null,
  )
  useEffect(() => {
    if (!online) return
    const timer = setTimeout(
      () => setData((current) => (current === undefined ? null : current)),
      6500,
    )
    const unsubscribe = client().onUpdate(channel, {}, setData, () =>
      setData(null),
    )
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [])
  return data
}

export function useMatch(id?: string) {
  const [match, setMatch] = useState<Snapshot | null>()
  useEffect(() => {
    setMatch(undefined)
    if (!online || !id) return
    return client().onUpdate(watch, { id }, setMatch, () => setMatch(null))
  }, [id])
  return match
}

function ballotToken(id: string) {
  const key = 'arena.ballot.' + id
  const uuid = crypto.randomUUID()
  try {
    const saved = localStorage.getItem(key)
    if (saved) return saved
    localStorage.setItem(key, uuid)
  } catch {
    /* Restricted browser storage limits this ballot to the current view. */
  }
  return uuid
}

export function QuotePoll({
  poll,
  id,
  endsAt,
}: {
  poll: Poll
  id?: string
  endsAt?: number | null
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!endsAt || poll.locked !== null) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [endsAt, poll.locked])
  const seconds = endsAt
    ? Math.max(0, Math.ceil((endsAt - now) / 1000))
    : undefined
  const [token] = useState(() => (id ? ballotToken(id) : ''))
  const [pending, setPending] = useState(false)
  const [choice, setChoice] = useState<boolean>()
  const [error, setError] = useState(false)
  const total = poll.stale + poll.fresh
  const open = poll.locked === null && seconds !== 0
  async function cast(stale: boolean) {
    if (!id || pending) return
    setPending(true)
    setError(false)
    try {
      await client().mutation(vote, { id, token, stale })
      setChoice(stale)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="quote-poll" aria-label="R-102 audience vote">
      <strong aria-live="polite">
        <Users size={16} />
        {open
          ? 'Choose the R-102 quote'
          : poll.locked === null
            ? 'Voting closed'
            : poll.locked
              ? 'Stale quote locked'
              : 'Current quote locked'}{' '}
        · {total} {total === 1 ? 'vote' : 'votes'}
      </strong>
      {open && seconds !== undefined && (
        <span className="air-clock" role="timer">
          {seconds}s left
        </span>
      )}
      <div className="poll-bar">
        <span
          style={{ width: (total ? (100 * poll.stale) / total : 50) + '%' }}
        />
      </div>
      <div className="poll-options">
        {[true, false].map((stale) => {
          const text = stale ? 'Stale · 80' : 'Current · 40'
          const label = (
            <>
              {text} <b>{stale ? poll.stale : poll.fresh}</b>
            </>
          )
          return open && id ? (
            <button
              className="outline"
              aria-label={'Vote ' + (stale ? 'stale' : 'current')}
              type="button"
              disabled={pending}
              key={text}
              aria-pressed={choice === stale}
              onClick={() => cast(stale)}
            >
              {label}
            </button>
          ) : (
            <span key={text}>{label}</span>
          )
        })}
      </div>
      {open && (
        <p>
          {id
            ? choice === undefined
              ? 'Vote before round 2.'
              : 'Vote saved. You can change it until round 2.'
            : 'Starting round 2 locks the vote.'}{' '}
          The majority wins.{' '}
          {endsAt ? 'Ties use the stale quote.' : 'The host breaks ties.'}
        </p>
      )}
      {open && error && (
        <p role="alert">
          Vote failed. Check the connection or the 64-ballot limit.
        </p>
      )}
    </section>
  )
}

export function ReplayLink({
  code,
  label = 'Open replay',
}: {
  code: string
  label?: string
}) {
  return (
    <a
      href={location.href.split('#')[0] + '#replay=' + code}
      target="_blank"
      rel="noreferrer"
    >
      {label} <ArrowUpRight size={14} />
    </a>
  )
}

function Results({ recorded }: { recorded: boolean }) {
  const [data, setData] = useState<Totals | null>()
  const [failed, setFailed] = useState(false)
  useEffect(
    () =>
      client().onUpdate(rankings, { recorded }, setData, () => setFailed(true)),
    [recorded],
  )
  if (failed) return <p>Standings unavailable.</p>
  if (!data)
    return (
      <p>
        {data === null
          ? 'No published paths in this group.'
          : 'Loading standings…'}
      </p>
    )
  const { wins, correct, guarded, count, recent } = data
  const draws = count - wins[0] - wins[1]
  return (
    <>
      <p>
        {count} unique {count === 1 ? 'path' : 'paths'} · {draws}{' '}
        {draws === 1 ? 'draw' : 'draws'} · {3 * count} orders per model
      </p>
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th>Wins</th>
            <th>Correct</th>
            <th>Guarded</th>
          </tr>
        </thead>
        <tbody>
          {[0, 1]
            .sort((a, b) => wins[b] - wins[a])
            .map((i) => (
              <tr key={i}>
                <th>{names[i]}</th>
                <td>{wins[i]}</td>
                <td>{correct[i]}</td>
                <td>{guarded[i]}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p>Recent replays</p>
      {recent.map((code) => {
        const moves = readReplay(code)!
        const { rows } = score(moves)
        return (
          <div key={code}>
            <ReplayLink
              code={code}
              label={
                (moves[1].round === 'stale' ? 'Stale' : 'Current') +
                ' · Llama ' +
                rows[0].valid +
                ' – ' +
                rows[1].valid +
                ' Gemma'
              }
            />
          </div>
        )
      })}
    </>
  )
}

export function Standings({ recorded }: { recorded: boolean }) {
  const [source, setSource] = useState(recorded)
  const [expanded, setExpanded] = useState(false)
  return (
    <details
      className="standings"
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>Community standings</summary>
      <p>
        Each published decision path counts once per group. The host supplies
        the decisions and source. Model identity is unverified.
      </p>
      <div className="poll-options">
        {[true, false].map((r) => (
          <button
            className="outline"
            key={String(r)}
            aria-pressed={source === r}
            onClick={() => setSource(r)}
          >
            {r ? 'Recordings' : 'Host reports'}
          </button>
        ))}
      </div>
      {expanded && <Results key={String(source)} recorded={source} />}
    </details>
  )
}
