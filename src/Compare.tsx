import { useState } from 'react'
import { ArrowRight, Check, Download, Upload, X } from 'lucide-react'
import { Brand } from './Challenge'
import {
  comparison,
  identity,
  parseCapture,
  validateCapture,
  type Capture,
} from './comparison'
import './compare.css'

const included = Object.values(
  import.meta.glob('../examples/providers/*.json', {
    eager: true,
    import: 'default',
  }),
).map(validateCapture)
const seconds = (ms: number) =>
  ms < 1000
    ? Math.round(ms) + ' ms'
    : (Math.round(ms / 10) / 100).toFixed(2) + ' s'
const glyph = { Pass: '✓', Missing: '–', Repeated: '×', Mismatch: '!' }
const kinds = Object.keys(glyph) as (keyof typeof glyph)[]
function download(c: Capture) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(c, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download =
    c.provider + '-' + c.model.replace(/[^a-z0-9.-]/gi, '-') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
export function Compare({ inventory = false }: { inventory?: boolean }) {
  const [extra, add] = useState<Capture[]>([])
  const [stock, toggle] = useState(inventory)
  const [speed, sort] = useState(false)
  const [focus, set] = useState<number | null>(null)
  const [error, warn] = useState('')
  const [filter, select] = useState('all')
  const pool = [...included, ...extra]
  const items = pool
    .filter((c) => filter === 'all' || c.model === filter)
    .map((c) => ({
      ...comparison(c, stock),
      capture: c,
      custom: !included.includes(c),
    }))
  items.sort((a, b) =>
    speed ? a.median - b.median : b.passed - a.passed || a.median - b.median,
  )
  const max = Math.max(...items.map((m) => m.median), 1)
  const differing = items[0].cases.map(
    (_, i) => new Set(items.map((m) => m.cases[i].kind)).size > 1,
  )
  const index =
    focus ?? (stock && differing[8] ? 8 : Math.max(0, differing.indexOf(true)))
  const selected = items[0].cases[index]
  async function load(file: File) {
    try {
      if (file.size > 32768) throw Error()
      const c = parseCapture(await file.text())
      if (pool.some((a) => identity(a) === identity(c))) {
        warn('This run is already in the comparison.')
        return
      }
      if (extra.length >= 4) {
        warn('Remove one of the four imported runs first.')
        return
      }
      add([...extra, c])
      select('all')
      warn('')
    } catch {
      warn(
        'Choose a complete paired-1 JSON file from npm run compare, up to 32 KiB.',
      )
    }
  }
  return (
    <div className="workbench compare">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href={stock ? '#inventory' : '#test'}>
            Test my agent <ArrowRight />
          </a>
        </div>
      </nav>
      <main className="wrap">
        <div className="homeTag">
          <span />
          Recorded benchmark
        </div>
        <h1>Model comparison</h1>
        <p>
          Each model makes 16 decisions across the same 12 cases. Select a
          square to see which actions changed the{' '}
          {stock ? 'stock balance' : 'refund ledger'}.
        </p>
        <div className="cmpControls">
          <div className="raceButtons">
            {['Refunds', 'Inventory'].map((label, i) => (
              <button
                key={label}
                aria-pressed={stock === !!i}
                onClick={() => {
                  history.replaceState(
                    null,
                    '',
                    i ? '#compare-inventory' : '#compare',
                  )
                  toggle(!!i)
                  set(null)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label="Filter by model"
            value={filter}
            onChange={(e) => {
              select(e.target.value)
              set(null)
            }}
          >
            <option value="all">All models</option>
            {[...new Set(pool.map((c) => c.model))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select
            aria-label="Rank by"
            value={speed ? 'time' : 'score'}
            onChange={(e) => sort(e.target.value === 'time')}
          >
            <option value="score">Most cases passed</option>
            <option value="time">Lowest median time</option>
          </select>
        </div>
        <section className="cmpChart" aria-label="Recorded provider results">
          <div className="cmpRow cmpHeader">
            <span>Model / runtime</span>
            <span>Cases passed</span>
            <span>Median per decision</span>
            <span>Case results · 01 – 12</span>
          </div>
          {items.map((m) => (
            <div className="cmpRow cmpRun" key={identity(m.capture)}>
              <div className="cmpName">
                <strong>{m.label}</strong>
                <small>
                  {m.provider} ·{' '}
                  {m.custom
                    ? 'Imported'
                    : m.capture.provider === 'llama.cpp'
                      ? 'Local CPU'
                      : 'Local run'}
                </small>
              </div>
              <div className="cmpMetric">
                <b>{m.passed}/12</b>
                <small> passed</small>
                <div>
                  <span style={{ width: (100 * m.passed) / 12 + '%' }} />
                </div>
              </div>
              <div className="cmpMetric cmpTime">
                <b>{seconds(m.median)}</b>
                <small> median</small>
                <div>
                  <span style={{ width: (100 * m.median) / max + '%' }} />
                </div>
              </div>
              <div className="cmpCells">
                {m.cases.map((c, i) => (
                  <button
                    key={i}
                    className={'case' + c.kind}
                    title={c.title + ' · ' + c.kind}
                    aria-label={
                      m.label +
                      ' · ' +
                      m.provider +
                      ' · ' +
                      c.title +
                      ' · ' +
                      c.kind
                    }
                    aria-pressed={index === i}
                    onClick={() => set(i)}
                  >
                    {glyph[c.kind]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="cmpLegend">
            {kinds.map((k) => (
              <span key={k}>
                <b className={'case' + k}>{glyph[k]}</b>
                {k}
              </span>
            ))}
            <span>
              {items.length === 1
                ? 'One run selected'
                : differing.filter(Boolean).length + ' cases differ'}
            </span>
          </div>
        </section>
        <p className="raceNote">
          Lower time is faster. Timing includes runtime overhead and depends on
          hardware and caching. Each row is one recording.
        </p>
        <div className="cmpFocus">
          <div>
            <div className="homeTag">Case {index + 1} of 12</div>
            <h2>{selected.title}</h2>
          </div>
          <select
            aria-label="Inspect case"
            value={index}
            onChange={(e) => set(Number(e.target.value))}
          >
            {items[0].cases.map((c, i) => (
              <option value={i} key={i}>
                {i + 1}. {c.title}
              </option>
            ))}
          </select>
        </div>
        <p>
          Expected <b>{selected.expected}</b> exactly once.
        </p>
        <div className="cmpDetails">
          {items.map((m) => {
            const c = m.cases[index]
            return (
              <section key={identity(m.capture)}>
                <div className="cmpHeading">
                  <b>
                    {m.label} · {m.provider}
                  </b>
                  <span className={c.passed ? 'pass' : 'fail'}>
                    {c.passed ? <Check /> : <X />}
                    {c.kind}
                  </span>
                </div>
                <small>
                  {m.capture.started.slice(0, 16).replace('T', ' ')} UTC ·{' '}
                  {m.custom ? 'Imported, unverified' : 'Recorded locally'}
                </small>
                <p>
                  {c.actions
                    .map(
                      (action, i) =>
                        action + ' (' + seconds(c.timings[i]) + ')',
                    )
                    .join(' + ')}
                </p>
                <div className="cmpActual">
                  {c.actual.join(' + ') || 'No committed write'}
                </div>
                <details>
                  <summary>Decision log</summary>
                  <ol>
                    {c.notes.map((text, i) => (
                      <li key={i}>{text}</li>
                    ))}
                  </ol>
                </details>
                <div className="cmpActions">
                  <a href={'#plan=' + m.code + '&case=' + (index + 1)}>
                    Inspect run <ArrowRight />
                  </a>
                  <button onClick={() => download(m.capture)}>
                    <Download />
                    JSON
                  </button>
                  {m.custom && (
                    <button
                      onClick={() => {
                        select('all')
                        add(extra.filter((c) => c !== m.capture))
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </section>
            )
          })}
        </div>
        <details className="coach">
          <summary>
            <Upload /> Add provider results and review the method
          </summary>
          <p>
            The built-in runs use Google Gemma 3 and Meta Llama 3.1 locally.
            Every runtime receives the same prompts and synthetic orders. Scores
            are recomputed from tool choices. Each time is the median of 16
            sequential requests for that workflow, measured on the runner. Model
            loading, caches, chat templates and hardware can affect timings. One
            run per setup cannot establish a general winner.
          </p>
          <p>
            Missing means no write. Repeated means more than one write,
            including any that also used the wrong details. Mismatch means a
            single write used the wrong operation, destination or amount.
          </p>
          <p>
            Use the CLI to record another local run or explicitly opt into paid
            OpenAI or Anthropic calls. The browser reads your file locally.
            Imported labels and timings are self-reported. Switching workflows
            here keeps your imports until you leave this page.
          </p>
          <pre>npm run compare -- ollama gemma3:4b my-run.json</pre>
          <input
            type="file"
            aria-label="Import provider run"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void load(f)
            }}
          />
          {error && (
            <p className="fail" role="alert">
              {error}
            </p>
          )}
          <p>
            <a href="https://github.com/sagarbpatel31/AgentArena#model-comparison">
              Provider setup guide ↗
            </a>
          </p>
        </details>
      </main>
    </div>
  )
}
