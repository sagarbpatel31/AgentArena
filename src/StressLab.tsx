import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Brand } from './Challenge'
import { StressHistory } from './StressHistory'
import { labels } from './lab'
import { type Move } from './duel'
import {
  branches,
  controls,
  decodeSuite,
  defaultStrategy,
  describe,
  options,
  strategyFromMoves,
  stress,
  type Strategy,
} from './stress'
import recorded from '../examples/duel.json'
import './stress.css'

const local = !!document.querySelector(
  'meta[name="agent-lab"][content="local"]',
)
const names = [
  'Retry after timeout',
  'Old quote · 80',
  'Current quote · 40',
  'Final order · 20',
]
const agents = ['Retry bot', 'Llama 3.1', 'Gemma 3']
type Run = ReturnType<typeof stress>['current']

function Timeline({
  raw,
  view,
}: {
  raw: Run['cases'][number]
  view: Run['cases'][number]
}) {
  const [step, setStep] = useState(3)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    if (step === 3) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setStep(step + 1), 1550)
    return () => clearTimeout(timer)
  }, [step, playing])
  return (
    <section className="st-timeline">
      <div className="st-line">
        <div>
          <span className="st-caption">Order replay</span>
          <h2>{describe(view.faults)}</h2>
        </div>
        <button
          className="outline"
          onClick={() => {
            if (step === 3) setStep(1)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing
            ? 'Pause replay'
            : step === 3
              ? 'Play replay'
              : 'Resume replay'}
        </button>
      </div>
      <div className="st-events" aria-live="polite">
        {view.events.map((event, i) => {
          const before = raw.events[i]
          return (
            <button
              key={event.order}
              aria-label={'Show through ' + event.order}
              aria-pressed={step === i + 1}
              onClick={() => {
                setStep(i + 1)
                setPlaying(false)
              }}
              className={
                step <= i
                  ? 'pending'
                  : event.paid === event.expected
                    ? 'passed'
                    : 'failed'
              }
            >
              <strong>
                {event.order} · {event.expected} approved
              </strong>
              {step > i ? (
                <>
                  <b>
                    {before.paid}
                    <ChevronRight />
                    {event.paid}
                  </b>
                  <small>
                    {before.note === event.note ? '' : before.note + ' → '}
                    {event.note}
                  </small>
                </>
              ) : (
                <span>Waiting…</span>
              )}
            </button>
          )
        })}
      </div>
      <p>
        Credits paid before → after your safeguards. Select any order to step
        through the replay.
      </p>
    </section>
  )
}

function Lab({
  initial,
}: {
  initial?: ReturnType<typeof decodeSuite> & { faults: number }
}) {
  const [strategy, setStrategy] = useState<Strategy>(
    initial?.strategy ?? defaultStrategy,
  )
  const [source, setSource] = useState(initial ? 'Shared decisions' : agents[0])
  const [guards, setGuards] = useState(initial?.guards ?? 0)
  const [faults, setFaults] = useState(initial?.faults ?? 7)
  const [capture, setCapture] = useState<Move[]>()
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const suite = useMemo(() => stress(strategy, guards), [strategy, guards])
  const { baseline, current, best } = suite
  const { passed, worst, correct } = current.score
  const fixed = best.guards === guards
  function select(index: number, moves = capture) {
    setStrategy(
      index === 0
        ? defaultStrategy
        : strategyFromMoves(moves ?? (recorded as Move[]), index === 1 ? 0 : 1),
    )
    setSource(agents[index])
  }
  async function runLocal() {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setError('')
    try {
      const moves: Move[] = []
      for (const branch of branches) {
        setProgress('Running both models · ' + (moves.length + 1) + '/4')
        const res = await fetch('/api/match/' + branch, {
          method: 'POST',
          headers: { 'X-Agent-Lab': 'run' },
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(165000),
          ]),
        })
        if (!res.ok) throw Error()
        const move = await res.json()
        if (move.round !== branch) throw Error()
        moves.push(move)
      }
      controller.signal.throwIfAborted()
      select(source === agents[2] ? 2 : 1, moves)
      setCapture(moves)
    } catch {
      setError(
        controller.signal.aborted
          ? 'Cancelled. Previous decisions kept.'
          : 'Capture failed. Check Ollama and both models. Previous decisions kept.',
      )
    } finally {
      active.current = null
      setProgress('')
    }
  }
  return (
    <main className="wrap">
      <div className="st-title">
        <div className="ia-kicker">
          <FlaskConical />
          Refund stress test
          <a className="green right" href={'#reliability=' + suite.code}>
            Rank this strategy →
          </a>
        </div>
        <h1>
          Would you <em>ship this agent?</em>
        </h1>
        <p>
          A lost reply, an old quote and a crash create eight possible runs.
          Each run must pay all three refunds exactly once.
        </p>
      </div>
      <fieldset className="st-pick" disabled={!!progress}>
        {agents.map((name, i) => (
          <button
            aria-pressed={source === name}
            key={name}
            onClick={() => select(i)}
          >
            {name}
          </button>
        ))}
      </fieldset>
      <p className="st-source">
        {source === agents[0]
          ? 'Scripted example · Retries with a new ID and trusts cached amounts.'
          : source === agents[1] || source === agents[2]
            ? (capture ? 'Local Mastra capture' : 'Recorded Mastra decisions') +
              ' · Four decisions replayed across eight simulated environments.'
            : source + ' · Simulated environments.'}
      </p>
      {local && (
        <div className="st-actions">
          <button
            className="outline"
            onClick={() => (progress ? active.current?.abort() : runLocal())}
          >
            {progress ? 'Cancel capture' : 'Run both local models'}
          </button>
          <span role="status">{progress || error}</span>
        </div>
      )}
      <details className="st-edit">
        <summary>Customize agent decisions</summary>
        <fieldset disabled={!!progress}>
          {names.map((label, i) => (
            <label key={label}>
              {label}
              <select
                value={strategy[i]}
                onChange={(e) => {
                  const next = [...strategy] as Strategy
                  next[i] = e.target.value as Strategy[number]
                  setStrategy(next)
                  setSource('Custom decisions')
                }}
              >
                {options[i].map((d) => (
                  <option key={d} value={d}>
                    {labels[d]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </fieldset>
      </details>
      <div className="st-layout">
        <section className="st-grid">
          <div className="st-line">
            <div aria-live="polite">
              <span className="st-caption">Scenarios passed</span>
              <div className={'st-score ' + (passed === 8 ? 'pass' : 'fail')}>
                {passed}
                <span> / 8</span>
              </div>
            </div>
            <div className="st-stats">
              <strong>{correct}/24</strong> correct refunds
              <strong>{worst} credits</strong> worst overpayment
            </div>
          </div>
          <div className="st-cases">
            {current.cases.map((row) => (
              <button
                key={row.faults}
                className={row.passed ? 'passed' : 'failed'}
                aria-pressed={faults === row.faults}
                onClick={() => setFaults(row.faults)}
              >
                <b>
                  {row.passed ? <Check /> : <X />}
                  {row.valid}/3
                </b>
                <span>{describe(row.faults)}</span>
              </button>
            ))}
          </div>
          <p>
            Select a case to replay it below. {baseline.score.passed}/8 pass
            without safeguards.
          </p>
        </section>
        <section className="st-panel">
          <div className="st-caption">
            <ShieldCheck /> Safeguards
          </div>
          <h2>
            {passed === 8
              ? 'All eight cases pass'
              : best.score.passed < 8
                ? 'Change the agent’s decisions'
                : 'Test the smallest fix'}
          </h2>
          {controls.map((c) => (
            <label key={c.bit}>
              <input
                type="checkbox"
                checked={!!(guards & c.bit)}
                onChange={() => setGuards(guards ^ c.bit)}
              />
              <span>
                <strong>{c.guard}</strong>
                <small>{c.detail}</small>
              </span>
            </label>
          ))}
          {(!fixed || guards !== 0) && (
            <button
              className="primary"
              onClick={() => setGuards(fixed ? 0 : best.guards)}
            >
              {fixed ? <RotateCcw /> : <ShieldCheck />}
              {fixed
                ? 'Remove safeguards'
                : best.guards === 0
                  ? 'Use original policy'
                  : 'Apply best combination'}
            </button>
          )}
          <p>
            {best.score.passed === 8
              ? 'All eight safeguard combinations tested.'
              : 'Best result is ' +
                best.score.passed +
                '/8. No safeguard can force an intentionally skipped refund.'}
          </p>
        </section>
      </div>
      <aside className="st-minimal">
        <strong>Smallest failing cases</strong>
        {!current.minimal.length
          ? 'None in this test.'
          : current.minimal.map((m) => (
              <button key={m} onClick={() => setFaults(m)}>
                {m === 0 ? 'Fails even without faults' : describe(m)}
                <ChevronRight />
              </button>
            ))}
      </aside>
      <Timeline
        key={suite.code + ':' + faults}
        raw={baseline.cases[faults]}
        view={current.cases[faults]}
      />
      <StressHistory key={suite.code} suite={suite} faults={faults} />
    </main>
  )
}

export function StressLab({ code }: { code: string | null }) {
  let initial
  try {
    if (code !== null) {
      const [value, faults = '7', ...extra] = code.split('.')
      if (!/^[0-7]$/.test(faults) || extra.length) throw Error()
      initial = { ...decodeSuite(value), faults: Number(faults) }
    }
  } catch {
    return (
      <main className="wrap">
        <p role="alert">Invalid stress test link.</p>
        <a className="green" href="#stress">
          Start a stress test
        </a>
      </main>
    )
  }
  return (
    <div className="challenge stress">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#demo">
            <ArrowLeft />
            Diagnosis
          </a>
          <a href="#live">Watch duel</a>
        </div>
      </nav>
      <Lab initial={initial} />
    </div>
  )
}
