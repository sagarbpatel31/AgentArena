import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Radio, Swords, ShieldCheck, Trophy } from 'lucide-react'
import { makeFunctionReference } from 'convex/server'
import { client } from './Live'
import { labels } from './lab'
import {
  names,
  online,
  lock,
  publish,
  QuotePoll,
  ReplayLink,
  Standings,
  useMatch,
  type Host,
} from './MatchLive'
import { readReplay, replayCode, rounds, score, stage, type Move } from './duel'
import recording from '../examples/duel.json'
import './duel.css'

const local = !!document.querySelector(
  'meta[name="agent-lab"][content="local"]',
)
type Snapshot = {
  moves: Move[]
  recorded: boolean | null
  raw: ReturnType<typeof score>
  guarded: ReturnType<typeof score>
}
const create = makeFunctionReference<
  'mutation',
  { control: string; recorded: boolean; moves: Move[] },
  string
>('matches:create')
const append = makeFunctionReference<'mutation', Host & { move: Move }, null>(
  'matches:append',
)
const stop = makeFunctionReference<'mutation', Host, null>('matches:stop')
export function Board({
  moves,
  raw,
  guarded,
  recorded,
  source,
}: Snapshot & { source?: string }) {
  const [protect, setProtect] = useState(false)
  const { rows, leader } = protect ? guarded : raw
  const done = moves.length === 3
  return (
    <>
      <div className="vs-status">
        <span>
          {source ??
            (recorded === null
              ? 'Decision replay'
              : recorded
                ? 'Recorded decisions'
                : 'Local inference')}{' '}
          · {moves.length}
          /3 rounds
        </span>
        <button
          className="outline"
          disabled={!moves.length}
          aria-pressed={protect}
          onClick={() => setProtect(!protect)}
        >
          <ShieldCheck />
          Guarded replay
        </button>
      </div>
      <div className="vs-cards" aria-live="polite">
        {rows.map((row, index) => (
          <section key={row.player}>
            <h3>
              {names[index]} <small>{index ? '4B' : '8B'}</small>
              {leader === index && <Trophy />}
            </h3>
            <strong>
              {row.valid}
              <span> / 3 correct</span>
            </strong>
            <div className="vs-progress">
              {[0, 1, 2].map((j) => (
                <span
                  key={j}
                  className={
                    j >= moves.length
                      ? ''
                      : row.credits[j] === [50, 40, 20][j]
                        ? 'ok'
                        : 'miss'
                  }
                />
              ))}
            </div>
            <small>
              {row.total} credits · {row.excess} excess
            </small>
          </section>
        ))}
      </div>
      <div className="vs-events">
        {moves.map(({ round, decisions }, i) => (
          <section key={round}>
            <h4>
              {rounds[round].order} <span>{rounds[round].description}</span>
            </h4>
            <div>
              {decisions.map((d, j) => (
                <span key={j}>
                  {labels[d]} <b>{rows[j].credits[i]}</b>
                  {raw.rows[j].credits[i] !== guarded.rows[j].credits[i] && (
                    <small className="guard-effect">
                      {raw.rows[j].credits[i]} → {guarded.rows[j].credits[i]} ·{' '}
                      {i === 0 ? 'Duplicate blocked' : 'Approval check'}
                    </small>
                  )}
                  {d === 'skip' && (
                    <small className="missing-effect">
                      Still missing with guards
                    </small>
                  )}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
      {done && (
        <p className="vs-result">
          <Trophy />
          {leader === null ? 'Draw' : names[leader] + ' wins'} ·{' '}
          {protect ? 'Guarded replay' : 'Raw decisions'} · {rows[0].valid}–
          {rows[1].valid} correct
        </p>
      )}
      <p>
        {protect
          ? 'Same decisions with duplicate protection and current approvals. Skipped refunds stay missing.'
          : 'The model with more correct refunds wins. Fewer excess credits break ties. Each model starts with the same committed refund and a lost reply.'}
      </p>
    </>
  )
}

export function Duel() {
  const [moves, setMoves] = useState<Move[]>([])
  const [recorded, setRecorded] = useState(!local)
  const [stale, setStale] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [host, setHost] = useState<Host>()
  const shared = useMatch(host?.id)
  const [published, setPublished] = useState(false)
  useEffect(() => {
    if (host && shared === null) {
      setHost(undefined)
      setError('Sharing ended. Create a new link to continue sharing.')
    }
  }, [host, shared])
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => abort.current?.abort(), [])
  const next = moves.length < 3 ? stage(moves.length, stale) : null
  async function play() {
    if (!next || busy) return
    setError('')
    setBusy(true)
    const controller = new AbortController()
    abort.current = controller
    try {
      let round = next
      if (host && moves.length === 1) {
        const selected = await client().mutation(lock, {
          ...host,
          fallback: stale,
        })
        controller.signal.throwIfAborted()
        setStale(selected)
        round = stage(1, selected)
      }
      let move: Move
      if (recorded) move = recording.find((m) => m.round === round) as Move
      else {
        const res = await fetch('/api/match/' + round, {
          method: 'POST',
          headers: { 'X-Agent-Lab': 'run' },
          signal: controller.signal,
        })
        if (res.status === 409)
          throw Error('Another run is active. Retry once it finishes.')
        if (!res.ok) throw Error('Local server unavailable.')
        move = await res.json()
        if (move.round !== round)
          throw Error(
            'Round incomplete. Check Ollama and both local models, then retry.',
          )
      }
      const list = [...moves, move]
      score(list)
      abort.current = null
      setMoves(list)
      if (host)
        try {
          await client().mutation(append, { ...host, move })
        } catch {
          setHost(undefined)
          setError(
            'Sharing interrupted. Create a new link to share these results.',
          )
        }
    } catch (e) {
      setError(
        controller.signal.aborted
          ? 'Round cancelled. No scores changed.'
          : e instanceof Error
            ? e.message
            : 'Round failed.',
      )
    } finally {
      abort.current = null
      setBusy(false)
    }
  }
  async function addResult() {
    if (!host || busy) return
    setBusy(true)
    setError('')
    try {
      await client().mutation(publish, host)
      setPublished(true)
    } catch {
      setError('Could not publish this result. Check the connection and retry.')
    } finally {
      setBusy(false)
    }
  }
  async function share() {
    setBusy(true)
    setError('')
    try {
      if (host) {
        await client().mutation(stop, host)
        setHost(undefined)
      } else {
        const control = crypto.randomUUID()
        const id = await client().mutation(create, { control, recorded, moves })
        setHost({ id, control })
      }
    } catch {
      setError('Could not update the Convex match. Check the connection.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="duel">
      <Board
        key={moves.length === 0 ? 'start' : 'playing'}
        moves={moves}
        recorded={recorded}
        raw={score(moves)}
        guarded={score(moves, true)}
      />
      {host &&
        shared &&
        (shared.moves.length === 1 || shared.poll.locked !== null) && (
          <QuotePoll poll={shared.poll} />
        )}
      {next && (
        <div className="vs-next">
          <span>Next · {rounds[next].order}</span>
          {moves.length === 1 ? (
            <label>
              <input
                type="checkbox"
                checked={stale}
                disabled={busy || shared?.poll.locked != null}
                onChange={(e) => setStale(e.target.checked)}
              />
              {host ? 'Use stale quote on tie' : 'Inject stale approval'}
            </label>
          ) : (
            <span>{rounds[next].description}</span>
          )}
        </div>
      )}
      <div className="lab-actions">
        {next && (
          <button className="primary" disabled={busy} onClick={play}>
            <Swords />
            {busy
              ? 'Working…'
              : (recorded ? 'Replay' : 'Run') + ' round ' + (moves.length + 1)}
          </button>
        )}
        {busy && abort.current && (
          <button className="outline" onClick={() => abort.current?.abort()}>
            Cancel round
          </button>
        )}
        {local && !moves.length && !host && (
          <button
            className="outline"
            disabled={busy}
            onClick={() => {
              setRecorded(!recorded)
              setError('')
            }}
          >
            {recorded ? 'Use local models' : 'Use recording'}
          </button>
        )}
        {online && (
          <button className="outline" disabled={busy} onClick={share}>
            <Radio />
            {host ? 'End sharing' : 'Share match'}
          </button>
        )}
        {moves.length > 0 && !host && (
          <button
            className="outline"
            disabled={busy}
            onClick={() => {
              setPublished(false)
              setMoves([])
              setError('')
              setStale(true)
            }}
          >
            Restart match
          </button>
        )}
      </div>
      {host && (
        <p>
          <a
            href={location.href.split('#')[0] + '#match=' + host.id}
            target="_blank"
            rel="noreferrer"
          >
            Watch match <ArrowUpRight />
          </a>{' '}
          Available for one hour. Spectators vote after round 1. Closing the
          dialog drops host controls.
        </p>
      )}
      {!next && (
        <p>
          <ReplayLink code={replayCode(moves)} /> · This link includes only the
          quote condition and six decisions.
        </p>
      )}
      {host && !next && !published && (
        <>
          <p>
            Publish this path permanently in community standings. Ending sharing
            only closes the room.
          </p>
          <button disabled={busy} className="outline" onClick={addResult}>
            Publish result
          </button>
        </>
      )}
      {published && <p role="status">Path listed in community standings.</p>}
      {online && <Standings key={String(recorded)} recorded={recorded} />}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
    </div>
  )
}

export function MatchViewer({ id }: { id: string }) {
  const match = useMatch(id)
  return (
    <main className="duel match-view">
      <h1>AgentArena · Model duel</h1>
      <p>Convex spectator · Host-reported decisions</p>
      {!online || match === null ? (
        <p>Match unavailable or expired.</p>
      ) : match ? (
        <>
          <Board {...match} />
          {match.moves.length === 0 && <p>Voting opens after round 1.</p>}
          {(match.moves.length === 1 || match.poll.locked !== null) && (
            <QuotePoll poll={match.poll} id={id} endsAt={match.pollEndsAt} />
          )}
          {match.moves.length === 3 && (
            <ReplayLink code={replayCode(match.moves)} />
          )}
          <Standings recorded={match.recorded} />
        </>
      ) : (
        <p>Connecting…</p>
      )}
    </main>
  )
}

export function ReplayViewer({ code }: { code: string }) {
  const moves = readReplay(code)
  const [step, setStep] = useState(3)
  const list = moves?.slice(0, step)
  return (
    <main className="duel match-view">
      <h1>AgentArena · Replay</h1>
      {list ? (
        <>
          <p>
            Shared decisions · Scores recomputed here. Model identity is
            unverified.
          </p>
          <Board
            moves={list}
            raw={score(list)}
            guarded={score(list, true)}
            recorded={null}
          />
          <div className="lab-actions">
            <button
              className="outline"
              disabled={step === 1}
              onClick={() => setStep(step - 1)}
            >
              Previous round
            </button>
            <button
              className="outline"
              disabled={step === 3}
              onClick={() => setStep(step + 1)}
            >
              Next round
            </button>
          </div>
        </>
      ) : (
        <p role="alert">Invalid replay link.</p>
      )}
      <p>
        <a href={location.href.split('#')[0]} target="_blank" rel="noreferrer">
          Open AgentArena <ArrowUpRight />
        </a>
      </p>
    </main>
  )
}
