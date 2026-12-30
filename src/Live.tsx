import reports from './impact.json'
import { useEffect, useMemo, useState } from 'react'
import { ConvexClient } from 'convex/browser'
import { makeFunctionReference } from 'convex/server'
import { Radio, Copy, Check, ArrowUpRight, ScanSearch } from 'lucide-react'
import { Arena, clock } from './Arena'
import { scenarios, type ScenarioId } from './scenarios'
import { type Config, type Frame, type Fault } from './engine'

type State = {
  config: Config & { scenario: ScenarioId }
  index: number
  playing: boolean
}
type Host = { id: string; control: string }
type Screen = State & {
  frame: Frame
  duration: number
  total: number
  score: { valid: number; duplicates: number; excess: number; missing: number }
}
type Impact = {
  fault: Fault
  extraCorrect: number
  avoidedDuplicates: number
  savedCredits: number
}
const url = import.meta.env.VITE_CONVEX_URL
let connection: ConvexClient | undefined
export function client() {
  return (connection ??= new ConvexClient(url))
}
const create = makeFunctionReference<
  'mutation',
  { control: string; state: State },
  string
>('rooms:create')
const publish = makeFunctionReference<
  'mutation',
  Host & { state: State },
  null
>('rooms:publish')
const stop = makeFunctionReference<'mutation', Host, null>('rooms:stop')
const watch = makeFunctionReference<'query', { id: string }, Screen | null>(
  'rooms:watch',
)

export function Broadcast({
  config,
  index,
  playing,
}: {
  config: Config
  index: number
  playing: boolean
}) {
  const [host, setHost] = useState<Host>()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const state = useMemo(
    () => ({
      config: {
        ...config,
        scenario: config.scenario ?? ('airline' as ScenarioId),
      },
      index,
      playing,
    }),
    [config, index, playing],
  )
  const link = host ? location.href.split('#')[0] + '#watch=' + host.id : ''
  useEffect(() => {
    if (!host) return
    let active = true
    const timer = setTimeout(() => {
      client()
        .mutation(publish, { ...host, state })
        .catch(() => {
          if (active) {
            setHost(undefined)
            setMessage('Live session unavailable. Start a new room.')
          }
        })
    }, 35)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [host, state])
  if (!url) return null
  async function change() {
    setPending(true)
    setMessage('')
    try {
      if (host) {
        await client().mutation(stop, host)
        setHost(undefined)
        setCopied(false)
      } else {
        const control = crypto.randomUUID()
        const id = await client().mutation(create, { control, state })
        setHost({ id, control })
      }
    } catch {
      setMessage('Could not update the room. Check the Convex connection.')
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="sharing">
      {host && (
        <>
          <strong className="green">
            <Radio />
            Live room
          </strong>
          <a className="watchLink" href={link} target="_blank" rel="noreferrer">
            Watch in a new tab <ArrowUpRight />
          </a>
          <button
            className="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link)
                setCopied(true)
              } catch {
                setMessage('Use the watch link to copy the URL.')
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy viewer link'}
          </button>
        </>
      )}
      <button className="outline" disabled={pending} onClick={change}>
        {!host && <Radio />}
        {pending ? 'Connecting…' : host ? 'End room' : 'Share live'}
      </button>
      <small>
        {message ||
          (host
            ? 'Read-only · expires in one hour'
            : 'Show this experiment to another viewer in real time.')}
      </small>
    </div>
  )
}

export function Spectator({ id }: { id: string }) {
  const [screen, setScreen] = useState<Screen | null>()
  useEffect(() => {
    if (!url) return
    const cancel = client().onUpdate(watch, { id }, setScreen, () =>
      setScreen(null),
    )
    return () => cancel()
  }, [id])
  const home = location.href.split('#')[0] + '#simulator'
  if (!screen)
    return (
      <main className="wrap">
        <div className="intro">
          <h2>
            {!url
              ? 'This build has no Convex connection'
              : screen === null
                ? 'This room has ended or is unavailable'
                : 'Connecting to live room…'}
          </h2>
          <a className="watchLink" href={home}>
            Open simulator
          </a>
        </div>
      </main>
    )
  const { config, frame, duration, playing, index, total, score } = screen
  const spec = scenarios[config.scenario]
  return (
    <main className="wrap">
      <div className="intro">
        <div>
          <div className="eyebrow">
            <Radio />
            Convex live · spectator
          </div>
          <h1>{spec.title}</h1>
          <p>
            {config.recovery ? 'Auto-recovery' : 'Baseline'} · Event {index} of{' '}
            {total} · {clock(frame.at)}
          </p>
        </div>
        <a className="watchLink" href={home}>
          Open simulator <ArrowUpRight />
        </a>
      </div>
      <div className="grid">
        <Arena
          {...{
            scenario: config.scenario,
            frame,
            time: frame.at,
            duration,
            playing: playing && index < total,
          }}
          readOnly
        />
        <section className="panel">
          <header>
            <h2>Verified ledger</h2>
          </header>
          <div className="numbers">
            <div>
              {spec.metric}
              <strong>{score.valid} / 3</strong>
            </div>
            <div>
              {spec.duplicates}
              <strong>{score.duplicates}</strong>
            </div>
            {config.scenario === 'refunds' && (
              <div>
                Excess credits<strong>{score.excess}</strong>
              </div>
            )}
            <div>
              Faults triggered<strong>{frame.faults}</strong>
            </div>
            <div>
              Retries<strong>{frame.retries}</strong>
            </div>
          </div>
          <div className="details">
            <h3>Latest event</h3>
            <p>{frame.message}</p>
            <small>
              The host controls this run. Convex computes the ledger from the
              scenario and event number.
            </small>
          </div>
        </section>
      </div>
    </main>
  )
}

export function Diagnosis({ config }: { config: Config }) {
  const [visible, setVisible] = useState(false)
  const { scenario = 'airline', timeout, stale, crash } = config
  if (!(timeout || stale || crash)) return null
  const labels = {
    timeout: 'Lost confirmation',
    stale: scenario === 'refunds' ? 'Stale approval' : 'Stale seat map',
    crash: 'Worker crash',
  }
  const key =
    scenario + '-' + (+timeout + 2 * Number(stale) + 4 * Number(crash))
  const items = reports[key as keyof typeof reports] as Impact[]
  return (
    <section className="diagnosis">
      {!visible ? (
        <>
          <button className="outline" onClick={() => setVisible(true)}>
            <ScanSearch />
            Explain failures
          </button>
          <small>
            Compare precomputed Mastra runs with one fault removed at a time.
          </small>
        </>
      ) : (
        <>
          <h3>Fault impact · Mastra</h3>
          <p>
            Each row removes just one fault from the baseline. Impacts can
            overlap.
          </p>
          {items.map((item) => (
            <div key={item.fault}>
              <strong>{labels[item.fault]}</strong>
              <span>
                {item.extraCorrect} more correct · {item.avoidedDuplicates}{' '}
                fewer duplicates
              </span>
              {scenario === 'refunds' && (
                <strong className="green">
                  {item.savedCredits} credits saved
                </strong>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  )
}
