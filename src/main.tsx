import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  BookOpen,
  Bot as Robot,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Database,
  Download,
  Gauge,
  History,
  ListFilter,
  Pause,
  Plane,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Unplug,
  X,
  Zap,
} from 'lucide-react'
import { Arena, clock } from './Arena'
import {
  audit,
  frameAt,
  initial,
  names,
  simulate,
  summary,
  validConfig,
  type Config,
  type Fault,
} from './engine'
import { Verification } from './Verification'
import { canChange } from './engine'
import './style.css'

const faults = [
  {
    id: 'timeout',
    name: 'API timeout',
    icon: Clock3,
    hint: 'Drop a booking confirmation.',
  },
  {
    id: 'stale',
    name: 'Stale inventory',
    icon: Database,
    hint: 'Return an outdated seat map.',
  },
  {
    id: 'crash',
    name: 'Agent crash',
    icon: Unplug,
    hint: 'Stop Echo before checkout.',
  },
] as const
type Run = { date: number; config: Config }
const historyKey = 'arena:runs:v1'
function readRuns(): Run[] {
  try {
    const data = JSON.parse(localStorage.getItem(historyKey) || '[]')
    if (Array.isArray(data))
      return data
        .filter((r) => Number.isFinite(r?.date) && validConfig(r.config))
        .slice(0, 30)
  } catch {
    /* Private windows can disable storage. */
  }
  return []
}
function saveTrace(config: Config) {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          version: 1,
          scenario: 'AA 204',
          config,
          result: summary(config),
          frames: simulate(config),
        },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download =
    'AA204-' + (config.recovery ? 'protected' : 'baseline') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
function Toggle({
  label,
  checked,
  disabled,
  click,
}: {
  label: string
  checked: boolean
  disabled: boolean
  click: () => void
}) {
  return (
    <button
      className="switch"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={click}
    >
      <span />
    </button>
  )
}

function App() {
  const [config, setConfig] = useState(initial)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [runs, setRuns] = useState(readRuns)
  const [temporary, setTemporary] = useState(false)
  const [modal, setModal] = useState<'Guide' | 'Run history' | null>(null)
  const [filter, setFilter] = useState('All events')
  const dialog = useRef<HTMLDialogElement>(null)
  const saved = useRef(false)
  const frames = useMemo(() => simulate(config), [config])
  const duration = frames.at(-1)!.at
  const index = frameAt(frames, time)
  const frame = frames[index]
  const { valid, duplicates, byAgent } = audit(frame.ledger)
  const done = time >= duration
  const paired = summary({ ...config, recovery: !config.recovery })
  const locked = (time > 0 && !done) || playing
  const compareLabel = config.recovery ? 'baseline' : 'recovery'
  const selected = faults.filter((f) => config[f.id]).length

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now(),
        elapsed = now - last
      last = now
      setTime((t) => Math.min(duration, t + elapsed * speed))
    }, 40)
    return () => clearInterval(timer)
  }, [playing, speed, duration])
  useEffect(() => {
    if (!done) return
    setPlaying(false)
    if (saved.current) return
    saved.current = true
    const next = [{ date: Date.now(), config }, ...runs].slice(0, 30)
    setRuns(next)
    try {
      localStorage.setItem(historyKey, JSON.stringify(next))
    } catch {
      setTemporary(true)
    }
  }, [done, config, runs])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
  }, [modal])

  function reset(next: Config = config, start = false) {
    setPlaying(start)
    setTime(0)
    setConfig(next)
    saved.current = false
    setFilter('All events')
  }
  function play() {
    if (done) reset(config, true)
    else setPlaying(!playing)
  }
  function seek(t: number) {
    setPlaying(false)
    setTime(t)
  }
  function open(view: 'Guide' | 'Run history') {
    setPlaying(false)
    setModal(view)
  }
  function toggle(key: Fault | 'recovery') {
    const next = { ...config, [key]: !config[key] }
    if (!locked) reset(next)
    else if (canChange(config, key, time)) {
      saved.current = false
      setConfig(next)
    }
  }
  const events = frames
    .slice(0, index + 1)
    .reverse()
    .filter(
      (row) =>
        filter === 'All events' ||
        (filter === 'Faults'
          ? row.kind === 'fault' || row.kind === 'error'
          : names[row.agent] === filter),
    )

  return (
    <>
      <nav>
        <div className="wrap">
          <div className="brand">
            <svg viewBox="0 0 38 36" aria-hidden="true">
              <path
                fill="currentColor"
                d="M0 32 16 3h7L7 32zm12 0L25 9l13 23h-8l-5-10-5 10z"
              />
            </svg>
            AgentArena
          </div>
          <button
            className="navlink current"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <Activity />
            Simulator
          </button>
          <button className="navlink" onClick={() => open('Run history')}>
            <History />
            Run history
          </button>
          <span className="local right">
            <i />
            {import.meta.env.VITE_CONVEX_URL
              ? 'Cloud verification'
              : 'Local mode'}
          </span>
          <button className="guide" onClick={() => open('Guide')}>
            <BookOpen />
            Guide
          </button>
        </div>
      </nav>
      <main className="wrap">
        <div className="intro">
          <div>
            <div className="eyebrow">
              <Plane />
              Flight AA 204<span>/</span>Simulation 01
            </div>
            <h1>Airline booking</h1>
            <p>
              Three agents compete for the last three seats. Test how they
              handle failures.
            </p>
          </div>
          <div className="buttons">
            <button
              className="outline"
              title="Reset simulation"
              onClick={() => reset()}
            >
              <RotateCcw />
              Reset
            </button>
            <button className="primary" onClick={play}>
              {playing ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
              {playing
                ? 'Pause'
                : done
                  ? 'Run again'
                  : time
                    ? 'Resume'
                    : 'Run simulation'}
            </button>
          </div>
        </div>
        <div className="grid">
          <Arena
            {...{ frame, time, duration, playing, speed }}
            onSpeed={setSpeed}
            onPlay={play}
            onSeek={seek}
            onStep={() => seek(frames[index + 1]?.at ?? duration)}
          />
          <section className="panel controls">
            <header>
              <h2>
                <SlidersHorizontal />
                Experiment setup
              </h2>
              <button
                title="How it works"
                className="icon right"
                onClick={() => open('Guide')}
              >
                <CircleHelp />
              </button>
            </header>
            <div className="setup">
              <div className="kicker">
                Fault injection <span>{selected} enabled</span>
              </div>
              {faults.map(({ id, name, icon: Icon, hint }) => (
                <div className="row" key={id}>
                  <div className={'badge ' + id}>
                    <Icon />
                  </div>
                  <div>
                    <strong>{name}</strong>
                    <small>{hint}</small>
                  </div>
                  <Toggle
                    label={name}
                    disabled={locked && !canChange(config, id, time)}
                    checked={config[id]}
                    click={() => toggle(id)}
                  />
                </div>
              ))}
              <div className="row recovery">
                <div className="badge">
                  <ShieldCheck />
                </div>
                <div>
                  <strong>Auto-recovery</strong>
                  <small>
                    {locked
                      ? 'Reset to change recovery.'
                      : 'Retry safely and resolve conflicts.'}
                  </small>
                </div>
                <Toggle
                  label="Auto-recovery"
                  disabled={locked}
                  checked={config.recovery}
                  click={() => toggle('recovery')}
                />
              </div>
            </div>
          </section>
          {done && (
            <section className="panel result">
              <div>
                <h2 className={valid === 3 ? 'green' : 'red'}>
                  <CheckCheck />
                  {valid === 3
                    ? 'All travelers seated'
                    : valid + ' of 3 travelers have a unique seat'}
                </h2>
                <p>
                  {duplicates} duplicate tickets ·{' '}
                  {byAgent.filter((rows) => !rows.length).length} missing
                  bookings. The {compareLabel} simulation gives {paired.valid}/3
                  unique seats and {paired.duplicates} duplicate tickets.
                </p>
              </div>
              <Verification config={config} />
              <button
                className="outline"
                onClick={() =>
                  reset({ ...config, recovery: !config.recovery }, true)
                }
              >
                Run {compareLabel}
                <ChevronRight />
              </button>
            </section>
          )}
          <section className="panel log">
            <header>
              <h2>
                <Terminal />
                Event log
              </h2>
              <span className="count">{events.length}</span>
              <label className="filter right">
                <ListFilter />
                <select
                  aria-label="Filter events"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {['All events', 'Faults', ...names].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <button
                title="Export complete trace"
                className="icon"
                disabled={!done}
                onClick={() => saveTrace(config)}
              >
                <Download />
              </button>
            </header>
            <div className="events">
              {events.length ? (
                events.map((log, i) => (
                  <div className={'line ' + log.kind} key={log.at + '-' + i}>
                    <code>{clock(log.at)}</code>
                    <span className={'tag agent' + log.agent}>
                      {names[log.agent] || 'System'}
                    </span>
                    <span>{log.message}</span>
                  </div>
                ))
              ) : (
                <p className="empty">No matching events yet.</p>
              )}
            </div>
          </section>
          <section className="panel metrics">
            <header>
              <h2>
                <Gauge />
                Run metrics
              </h2>
            </header>
            <div className="numbers">
              <div>
                <Robot />
                Unique bookings
                <strong>
                  {valid}
                  <em> / 3</em>
                </strong>
              </div>
              <div>
                <Copy />
                Duplicate tickets
                <strong className={duplicates ? 'red' : ''}>
                  {duplicates}
                </strong>
              </div>
              <div>
                <Zap />
                Faults triggered<strong>{frame.faults}</strong>
              </div>
              <div>
                <RotateCcw />
                Retries<strong>{frame.retries}</strong>
              </div>
            </div>
          </section>
        </div>
      </main>
      {modal && (
        <dialog
          ref={dialog}
          onClose={() => setModal(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close()
          }}
        >
          <section>
            <header>
              <h2>{modal}</h2>
              <button
                className="icon right"
                title="Close"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            <div className="details">
              {modal === 'Guide' ? (
                <>
                  <h3>Run a controlled experiment</h3>
                  <p>
                    These three scripted agents each need one seat. They prefer
                    the first available seat in row 12. All times are simulated.
                    No real reservations are made.
                  </p>
                  <h3>Choose what breaks</h3>
                  <p>
                    Atlas retries after losing a confirmation. Nova can receive
                    a stale seat map. Echo can crash before completing checkout.
                    During playback you can still change upcoming faults. Once a
                    decision is made, its switch locks until the run ends.
                  </p>
                  <h3>Check the ledger</h3>
                  <p>
                    A booking counts only if one traveler holds exactly one
                    ticket and nobody else has that seat. Extra tickets for the
                    same seat count as duplicates.
                  </p>
                  <h3>Compare recovery</h3>
                  <p>
                    Auto-recovery reuses request IDs, checks occupancy before
                    writing and restores crashed workers. Replay the same faults
                    with the other policy to compare.
                  </p>
                  <p>
                    Drag the timeline to inspect any step. Completed runs stay
                    in this browser, up to 30 at a time. Export a completed
                    trace as JSON from the event log.
                  </p>
                </>
              ) : (
                <>
                  {temporary && (
                    <p>
                      Storage is unavailable. History lasts until this tab
                      closes.
                    </p>
                  )}
                  {!runs.length && <p>Finish a simulation to save it here.</p>}
                  {runs.map((run) => {
                    const stats = summary(run.config)
                    return (
                      <div className="past" key={run.date}>
                        <div>
                          <strong>
                            {run.config.recovery ? 'Recovery' : 'Baseline'} ·{' '}
                            {stats.valid}/3 unique
                          </strong>
                          <small>
                            {faults
                              .filter((f) => run.config[f.id])
                              .map((f) => f.name)
                              .join(' · ') || 'No faults'}
                          </small>
                          <small>{new Date(run.date).toLocaleString()}</small>
                        </div>
                        <button
                          className="outline"
                          onClick={() => {
                            reset(run.config)
                            saved.current = true
                            seek(stats.duration)
                            dialog.current?.close()
                          }}
                        >
                          Inspect
                        </button>
                      </div>
                    )
                  })}
                </>
              )}
            </div>
          </section>
        </dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
