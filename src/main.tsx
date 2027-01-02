import {Audience} from './Audience'
import {Compare} from './Compare'
import {resolveWorkflow} from './workflows'
import {Workbench} from './Workbench'
import {Race} from './Race'
import {BreakLab} from './BreakLab'
import {Home} from './Home'
import { Incident } from './IncidentReview'
import { BattleArena } from './BattleArena'
import { Reliability } from './Leaderboard'
import { StressLab } from './StressLab'
import { Inspector } from './Inspector'
import { BroadcastPage } from './Broadcast'
import {Broadcast, Spectator, Diagnosis} from './Live'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity, Swords,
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
  Plane, ReceiptText, FileJson,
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
import {Duel,MatchViewer,ReplayViewer} from './MatchBoard'
import { Brand, Challenge } from './Challenge'
import { AgentLab } from './AgentLab'
import { TraceAudit } from './TraceAudit'
import { scenarios, type ScenarioId } from './scenarios'
import { toTrace } from './engine'

const faultList = (refunds:boolean) => [
  {
    id: 'timeout',
    name: 'API timeout',
    icon: Clock3,
    hint: 'Drop a write confirmation.',
  },
  {
    id: 'stale',
    name: refunds?'Stale approval':'Stale inventory',
    icon: Database,
    hint: refunds?'Use the old refund amount.':'Return an outdated seat map.',
  },
  {
    id: 'crash',
    name: 'Agent crash',
    icon: Unplug,
    hint: 'Stop Echo before the write.',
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
  const frames=simulate(config)
  const blob = new Blob(
    [
      JSON.stringify(
        {
          ...toTrace(frames.at(-1)!.ledger,config.scenario),
          scenario: config.scenario??'airline',
          config,
          result: summary(config),
          frames,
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
    (config.scenario??'airline') + '-' + (config.recovery ? 'protected' : 'baseline') + '.json'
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

const shortcuts = { duel:'Model duel', audit:'Audit trace',lab:'Agent lab' } as const
function App({start}:{start?:keyof typeof shortcuts}) {
  const [config, setConfig] = useState(initial)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [runs, setRuns] = useState(readRuns)
  const [temporary, setTemporary] = useState(false)
  const [modal, setModal] = useState<'Guide' | 'Run history' | 'Audit trace' | 'Agent lab' | 'Model duel' | null>(start ? shortcuts[start] : null)
  const [filter, setFilter] = useState('All events')
  const dialog = useRef<HTMLDialogElement>(null)
  const saved = useRef(false)
  const frames = useMemo(() => simulate(config), [config])
  const duration = frames.at(-1)!.at
  const index = frameAt(frames, time)
  const frame = frames[index]
  const scenario = config.scenario??'airline'
  const spec = scenarios[scenario]
  const refunds = scenario==='refunds'
  const faults = faultList(refunds)
  const { valid, duplicates, missing, excess } = audit(frame.ledger,scenario)
  const done = time >= duration
  const paired = useMemo(()=>summary({ ...config, recovery: !config.recovery }),[config])
  const unlocked = useMemo(()=>faultList(false).filter(f=>canChange(config,f.id,frame.at)).map(f=>f.id),[config,frame])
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
  function open(view: 'Guide' | 'Run history' | 'Audit trace' | 'Agent lab' | 'Model duel') {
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
          <Brand/>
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
              ? 'Convex enabled'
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
            <div className="scenarios" role="group" aria-label="Scenario">
              {(['airline','refunds'] as ScenarioId[]).map(id=>
                <button key={id} aria-pressed={scenario===id} onClick={()=>{if(id!==scenario)reset({...initial,scenario:id})}}>
                  {id==='airline'?<Plane/>:<ReceiptText/>}{id==='airline'?'Airline':'Refunds'}
                </button>)}
              <button onClick={()=>open('Audit trace')}><FileJson/>Audit trace</button>
              <button className="lab-entry" onClick={()=>open('Agent lab')}><Robot/>Agent lab</button>
              <button className="duel-entry" onClick={()=>open('Model duel')}><Swords/>Model duel</button>
            </div>
            <h1>{spec.title}</h1>
            <p>{spec.description}</p>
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
        <Broadcast config={config} index={index} playing={playing}/>
        <div className="grid">
          <Arena
            {...{ scenario, frame, time, duration, playing, speed }}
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
                    disabled={locked && !unlocked.includes(id)}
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
                    ? spec.success
                    : valid + ' of 3 ' + spec.outcome}
                </h2>
                <p>
                  {duplicates} {spec.duplicates.toLowerCase()} · {missing} missing
                  {refunds && ' · '+excess+' excess credits'}. The {compareLabel} simulation gives {paired.valid}/3 correct
                  {refunds ? ' and '+paired.excess+' excess credits.' : ' and '+paired.duplicates+' duplicate tickets.'}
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
              <Diagnosis config={config}/>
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
                {spec.metric}
                <strong>
                  {valid}
                  <em> / 3</em>
                </strong>
              </div>
              <div>
                <Copy />
                {spec.duplicates}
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
          className={modal==='Agent lab'||modal==='Model duel'?'lab-dialog':undefined}
          ref={dialog}
          onClose={() => {
            setModal(null)
            if (start) history.replaceState(null, '', '#simulator')
          }}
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
              {modal === 'Model duel' ? <Duel/> : modal === 'Agent lab' ? <AgentLab/> : modal === 'Audit trace' ? <TraceAudit/> : modal === 'Guide' ? (
                <>
                  <h3>Run a controlled experiment</h3>
                  <p>
                    Three scripted agents reserve seats or issue simulated refunds. Switching scenarios restores the default faults with recovery off. Each credit balance shows the amount issued versus approved. No real transactions occur.
                  </p>
                  <h3>Choose what breaks</h3>
                  <p>
                    Atlas retries after losing a confirmation. Nova can see an outdated seat map or refund amount. Echo can crash before writing.
                    During playback you can still change upcoming faults. Once a
                    decision is made, its switch locks until the run ends.
                  </p>
                  <h3>Check the ledger</h3>
                  <p>
                    Each task needs exactly one write to an allowed, unique target for the approved quantity. A duplicate and a missing refund cannot cancel each other out.
                  </p>
                  <h3>Compare recovery</h3>
                  <p>
                    Auto-recovery reuses request IDs, checks availability or approval before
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
                            {scenarios[run.config.scenario??'airline'].title} · {run.config.recovery ? 'Recovery' : 'Baseline'} ·{' '}
                            {stats.valid}/3 correct
                          </strong>
                          <small>
                            {faultList(run.config.scenario==='refunds')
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
function Route() {
  const hash = location.hash.slice(1)
  const params = new URLSearchParams(hash)
  if (!hash || hash==='home') return <Home/>
  if (params.has('join')) return <Audience id={params.get('join')||'invalid'}/>
  if (params.has('arena')) return <Audience rule={params.get('arena')||'H2-233'}/>
  if (params.has('break')) return <BreakLab rule={hash==='break'?'H2-233':params.get('break')!}/>
  if (hash==='compare'||hash==='compare-inventory') return <Compare inventory={hash==='compare-inventory'}/>
  if (params.has('plan')) {
    try {
      const {code}=resolveWorkflow(params.get('plan')!)
      const n=Number(params.get('case')??1)
      if(!Number.isInteger(n)||n<1||n>12) throw Error()
      return <Workbench initial={code} initialCase={n-1}/>
    } catch { return <main className="wrap"><p role="alert">Invalid comparison link.</p><a href="#compare">Compare models</a></main> }
  }
  if(hash==='inventory') return <Workbench inventory/>
  if (hash==='test') return <Workbench/>
  if (params.has('profile')) return <Workbench id={params.get('profile')!}/>
  if (hash==='race') return <Race/>
  if (hash === 'proof') return <Incident/>
  if (params.has('review')) return <Incident code={params.get('review')!}/>
  if (hash === 'battle' || params.has('battle')) return <BattleArena id={hash==='battle'?undefined:params.get('battle')||'invalid'}/>
  if (hash === 'reliability' || params.has('reliability')) return <Reliability code={hash==='reliability'?null:params.get('reliability')}/>
  if (hash === 'regression') return <Reliability sampleFirst/>
  if (hash === 'stress' || params.has('stress')) return <StressLab code={hash==='stress'?null:params.get('stress')}/>
  if (params.has('replay')) return <ReplayViewer code={params.get('replay')!}/>
  if (params.has('match')) return <MatchViewer id={params.get('match')!}/>
  if (params.has('watch')) return <Spectator id={params.get('watch')!}/>
  if (['','demo','email','llama','inspect'].includes(hash)) return <Inspector route={hash}/>
  if (hash === 'live') return <BroadcastPage/>
  if (hash === 'simulator') return <App/>
  if (Object.hasOwn(shortcuts, hash)) return <App start={hash as keyof typeof shortcuts}/>
  return <Challenge code={params.get('challenge')}/>
}

const root = createRoot(document.getElementById('root')!)
function renderRoute() {
  root.render(<Route key={location.hash}/>)
  window.scrollTo(0,0)
}
window.addEventListener('hashchange',renderRoute)
renderRoute()
