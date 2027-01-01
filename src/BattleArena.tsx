import { encodeReview } from './incident'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Play,
  Radio,
  Sparkles,
  Swords,
  X,
} from 'lucide-react'
import { makeFunctionReference } from 'convex/server'
import { Brand } from './Challenge'
import { client } from './Live'
import { online } from './MatchLive'
import { players } from './duel'
import {
  actionNames,
  describeTrial,
  fault,
  faults,
  labels,
  policies,
  policy,
  scoreBattle,
  validateDeck,
  type Action,
  type BattleState,
  type Game,
  type Workload,
} from './battle'
import { recordedGame } from './battlePacks'
import './battle.css'

const local = !!document.querySelector(
  'meta[name="agent-lab"][content="local"]',
)
const create = makeFunctionReference<
  'mutation',
  { control: string; workload: Workload; left: string; right: string },
  string
>('battles:create')
const watch = makeFunctionReference<
  'query',
  { id: string },
  BattleState | null
>('battles:watch')
const stop = makeFunctionReference<
  'mutation',
  { id: string; control: string },
  null
>('battles:stop')
type Room = { id: string; control?: string }
function exportRun(run: ReturnType<typeof scoreBattle>['rows'][number]) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify({ ...run.suite, readiness: run.readiness }, null, 2)],
      { type: 'application/json' },
    ),
  )
  a.download = run.suite.name.replaceAll(':', '-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

function Match({ state, source }: { state: BattleState; source: string }) {
  const { deck, score, moves } = state
  const [focus, setFocus] = useState<number>()
  const i = focus ?? Math.max(0, moves.length - 1)
  const current = deck.trials[i]
  const leading =
    score.leader === null
      ? score.complete
        ? 'Draw'
        : 'Level'
      : state.names[score.leader] + (score.complete ? ' wins' : ' leads')
  return (
    <>
      <div className="ba-top" role="status">
        <strong>
          {source} · {labels[deck.workload][0]}
        </strong>
        <span>
          {moves.length}/6 rounds · {leading}
        </span>
      </div>
      <div className="ba-pair">
        {score.rows.map((r, p) => (
          <section key={r.name} className="ba-card">
            <div className="ba-caption">
              Agent 0{p + 1}{' '}
              {score.leader === p && (
                <b>{score.complete ? 'Winner' : 'Leading'}</b>
              )}
            </div>
            <h2>{r.name}</h2>
            <div className="ba-stat">
              <strong>
                {r.readiness.passed}
                <small> / 6</small>
              </strong>
              <div>
                Deployment readiness
                <br />
                <b>
                  {r.readiness.score === null
                    ? 'In progress'
                    : r.readiness.score + '/100 · ' + r.readiness.status}
                </b>
              </div>
            </div>
            <div className="ba-track">
              {deck.trials.map((t, n) => (
                <button
                  key={n}
                  aria-pressed={i === n}
                  onClick={() => setFocus(n)}
                  title={faults[fault(t)]}
                  aria-label={
                    r.name +
                    ' · ' +
                    faults[fault(t)] +
                    ' · ' +
                    (n >= moves.length
                      ? 'pending'
                      : r.results[n]
                        ? 'passed'
                        : 'failed')
                  }
                  className={
                    n >= moves.length ? '' : r.results[n] ? 'ba-ok' : 'ba-bad'
                  }
                >
                  {n >= moves.length ? n + 1 : r.results[n] ? <Check /> : <X />}
                </button>
              ))}
            </div>
            {score.complete && (
              <>
                <p>
                  {r.readiness.fixes[0] ??
                    'All six scenarios passed. Review the evidence before deployment.'}
                </p>
                {r.readiness.fixes.length > 1 && (
                  <details>
                    <summary>More fixes</summary>
                    {r.readiness.fixes.slice(1).map((f) => (
                      <p key={f}>{f}</p>
                    ))}
                  </details>
                )}
                <button onClick={() => exportRun(r)}>
                  <Download />
                  Export {r.name}
                </button>
              </>
            )}
          </section>
        ))}
      </div>
      <section className="ba-card ba-detail">
        <div className="ba-caption">
          Round {i + 1} · {faults[fault(current)]}
          {focus !== undefined && (
            <button onClick={() => setFocus(undefined)}>Latest round</button>
          )}
        </div>
        <h2>{describeTrial(deck, i)}</h2>
        <div className="ba-pair">
          {score.rows.map((row, p) => {
            const trace = row.suite.cases[i]?.trace
            return (
              <div key={row.name}>
                <b>
                  {row.name} · {trace ? actionNames[moves[i][p]] : 'Pending'}
                </b>
                <p>
                  {trace
                    ? trace.effects
                        .map(
                          (e) =>
                            (e.agent === 'prior' ? 'Prior' : 'New') +
                            ' write of ' +
                            e.units +
                            ' to ' +
                            e.target,
                        )
                        .join(' · ') || 'No writes'
                    : 'Waiting for both decisions.'}
                </p>
              </div>
            )
          })}
        </div>
      </section>
      <p>
        Readiness is the percentage of cases with exactly the approved writes,
        rounded down. One failure puts deployment on hold. Six passes qualify
        for review. A win alone is insufficient.
      </p>
      {score.complete && (
        <div className="ba-actions">
          <a
            className="green"
            href={'#review=' + encodeReview(state)}
            target={online ? '_blank' : undefined}
            rel="noreferrer"
          >
            Diagnose this battle <ArrowRight />
          </a>
          <a className="green" href="#reliability">
            Compare exported runs on the leaderboard <ArrowRight />
          </a>
        </div>
      )}
    </>
  )
}

export function BattleArena({ id }: { id?: string }) {
  const [workload, setWorkload] = useState<Workload>('refunds')
  const [names, setNames] = useState<string[]>([policies[0], policies[2]])
  const [room, setRoom] = useState<Room | undefined>(id ? { id } : undefined)
  const [state, setState] = useState<BattleState>()
  const [source, setSource] = useState('')
  const [error, setError] = useState('')
  const [copy, setCopy] = useState('')
  const [running, setRunning] = useState(false)
  const [sequence, setSequence] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      controller.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (!room) return
    if (!online) {
      setError('Live viewing requires the hosted app.')
      return
    }
    return client().onUpdate(
      watch,
      { id: room.id },
      (view) => {
        if (!view) {
          setError('This room has closed or expired.')
          setState(undefined)
          return
        }
        setState(view)
        setSource(
          view.mode === 'models'
            ? view.score.complete
              ? 'Model results'
              : 'Live models'
            : view.score.complete
              ? 'Policy results'
              : 'Live policies',
        )
      },
      () => setError('Unable to open this battle. Check the room link.'),
    )
  }, [room])
  function display(game: Game, mode: BattleState['mode']) {
    setState({ ...game, mode, score: scoreBattle(game) })
  }
  async function begin(kind: 'policy' | 'replay' | 'generate') {
    setRunning(true)
    setSequence((n) => n + 1)
    setError('')
    setState(undefined)
    setCopy('')
    const abort = new AbortController()
    controller.current = abort
    try {
      if (kind === 'policy' && online) {
        setSource('Starting Convex room…')
        const control = crypto.randomUUID()
        const newId = await client().mutation(create, {
          workload,
          control,
          left: names[0],
          right: names[1],
        })
        if (active.current && !abort.signal.aborted)
          setRoom({ id: newId, control })
        else await client().mutation(stop, { id: newId, control })
        return
      }
      if (kind === 'generate') {
        setSource('Llama is generating six cases…')
        const res = await fetch('/api/battle/' + workload, {
          method: 'POST',
          headers: { 'X-Agent-Lab': 'run' },
          signal: abort.signal,
        })
        if (!res.ok || !res.body) throw Error()
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
        let game: Game | undefined,
          buffer = ''
        while (true) {
          const part = await reader.read()
          if (part.done) throw Error()
          buffer += part.value
          const lines = buffer.split('\n')
          buffer = lines.pop()!
          for (const line of lines) {
            const event = JSON.parse(line)
            if (event.error) throw Error()
            if (event.done && game?.moves.length === 6) {
              setSource('Local model results')
              return
            }
            if (event.deck && !game)
              game = {
                deck: validateDeck(event.deck),
                moves: [],
                names: [...players],
              }
            else if (
              game &&
              event.index === game.moves.length &&
              Array.isArray(event.pair)
            )
              game = { ...game, moves: [...game.moves, event.pair] }
            else throw Error()
            display(game, 'models')
            setSource('Live local models')
          }
        }
      }
      const sample = recordedGame(workload)
      const recorded = kind === 'replay'
      setSource(recorded ? 'Recorded models' : 'Local policies')
      const moves: Action[][] = []
      for (let round = 0; round <= 6; round++) {
        abort.signal.throwIfAborted()
        if (round > 0)
          moves.push(
            recorded
              ? sample.moves[round - 1]
              : names.map((name) =>
                  policy(name, sample.deck.trials[round - 1]),
                ),
          )
        display(
          {
            deck: sample.deck,
            names: recorded ? sample.names : names,
            moves: moves.slice(),
          },
          recorded ? 'models' : 'policy',
        )
        if (round < 6) await new Promise((resolve) => setTimeout(resolve, 1150))
      }
    } catch {
      if (active.current) {
        setError(
          abort.signal.aborted
            ? 'Run cancelled.'
            : kind === 'generate'
              ? 'Generation interrupted. Check Ollama and both models.'
              : 'Unable to start. Retry shortly or play a recorded battle.',
        )
        setState(undefined)
      }
    } finally {
      controller.current = null
      if (active.current) setRunning(false)
    }
  }
  const busy = running || !!room
  return (
    <div className="challenge battle">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#demo">
            <ArrowLeft />
            Diagnosis
          </a>
          <a href="#reliability">Leaderboard</a>
        </div>
      </nav>
      <main className="wrap">
        <div className="ba-caption">
          <Swords /> Reliability lab · 06 rounds
        </div>
        <h1>
          Agent <em>battles</em>
        </h1>
        <p>
          Two agents face the same AI-generated failures. Check which one can
          finish the job exactly once.
        </p>
        {!room && (
          <section className="ba-card">
            <div className="ba-setup">
              <label>
                Scenario pack
                <select
                  disabled={busy}
                  value={workload}
                  onChange={(e) => {
                    setWorkload(e.target.value as Workload)
                    setState(undefined)
                  }}
                >
                  <option value="refunds">Customer refunds</option>
                  <option value="inventory">Inventory transfers</option>
                </select>
              </label>
              {names.map((name, i) => (
                <label key={i}>
                  Policy {i + 1}
                  <select
                    disabled={busy}
                    value={name}
                    onChange={(e) => {
                      const next = names.slice()
                      if (next[1 - i] === e.target.value) next[1 - i] = name
                      next[i] = e.target.value
                      setNames(next)
                      setState(undefined)
                    }}
                  >
                    {policies.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="ba-actions">
              <button disabled={busy} onClick={() => begin('policy')}>
                <Radio />
                {online ? 'Start live battle' : 'Run policy battle'}
              </button>
              <button disabled={busy} onClick={() => begin('replay')}>
                <Play />
                Replay Llama vs Gemma
              </button>
              {local && (
                <button disabled={busy} onClick={() => begin('generate')}>
                  <Sparkles />
                  Generate and battle
                </button>
              )}
              {running && (
                <button onClick={() => controller.current?.abort()}>
                  Cancel
                </button>
              )}
            </div>
            <p>
              Policies follow fixed rules. Model replays use recorded Ollama
              decisions. Llama 3.1 designed the amounts and fault combinations.
            </p>
          </section>
        )}
        {room && (
          <div className="ba-actions">
            <button
              onClick={async () => {
                const link = location.href.split('#')[0] + '#battle=' + room.id
                try {
                  await navigator.clipboard.writeText(link)
                  setCopy('Link copied')
                } catch {
                  setCopy(link)
                }
              }}
            >
              <Copy />
              Copy spectator link
            </button>
            {room.control ? (
              <button
                onClick={async () => {
                  try {
                    await client().mutation(stop, {
                      id: room.id,
                      control: room.control!,
                    })
                    setRoom(undefined)
                    setError('')
                    setState(undefined)
                    setCopy('')
                  } catch {
                    setError(
                      'Could not close this room. It expires automatically.',
                    )
                  }
                }}
              >
                Close room
              </button>
            ) : (
              <a className="green" href="#battle">
                New battle
              </a>
            )}
            <span>{copy || 'Read-only link · 30-minute room'}</span>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {state ? (
          <Match key={sequence} state={state} source={source} />
        ) : (
          !error &&
          (busy ? (
            <p role="status">{source || 'Connecting to battle…'}</p>
          ) : (
            <div className="ba-preview">
              <div className="ba-caption">
                <Sparkles /> AI scenario preview
              </div>
              {recordedGame(workload).deck.trials.map((t, i) => (
                <details key={i}>
                  <summary>
                    0{i + 1} · {faults[fault(t)]}
                  </summary>
                  <p>{describeTrial(recordedGame(workload).deck, i)}</p>
                </details>
              ))}
            </div>
          ))
        )}
        <details className="ba-guide">
          <summary>How to generate fresh scenarios and run live models</summary>
          <p>
            Use Ollama with llama3.1:8b and gemma3:4b. Run{' '}
            <code>npm run lab</code> and open #battle locally for Generate and
            battle. Operators can use <code>npm run battle -- {workload}</code>{' '}
            to host a new model match on Convex.
          </p>
          <a
            className="green"
            href="https://github.com/sagarbpatel31/AgentArena#agent-battles"
            target="_blank"
            rel="noreferrer"
          >
            Setup guide <ArrowRight />
          </a>
        </details>
      </main>
    </div>
  )
}
