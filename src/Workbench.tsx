import { InventoryResults, WarehouseShift } from './InventoryResults'
import { stockReport, stockTools, stockEvents } from './inventory'
import {
  resolveWorkflow,
  isStock,
  importWorkflow,
  workflowFile,
} from './workflows'
import recorded from '../examples/gemma-field.json'
import { useEffect, useState } from 'react'
import { makeFunctionReference } from 'convex/server'
import { ArrowRight, Check, Copy, Download, Upload } from 'lucide-react'
import { Brand } from './Challenge'
import { client } from './Live'
import { Coach } from './Coach'
import { events, deck, tools, toolNames, type Tool } from './field'
import './workbench.css'

type Report = ReturnType<typeof resolveWorkflow>
type Published = { saved: number; report: Report }
type Entry = { id: string; saved: number; passed: number }
const connected = !!import.meta.env.VITE_CONVEX_URL
const test = makeFunctionReference<'query', { input: string }, Report>(
  'profiles:test',
)
const save = makeFunctionReference<'mutation', { input: string }, string>(
  'profiles:publish',
)
const read = makeFunctionReference<'query', { id: string }, Published | null>(
  'profiles:read',
)
const top = makeFunctionReference<'query', { inventory?: true }, Entry[]>(
  'profiles:board',
)
const names = ['New request', 'Timeout', 'After a crash']
const defaultAgent = 'H2-011'
const link = (id: string) => '#profile=' + id
const short = (id: string) => 'Profile ' + id.slice(-8).toUpperCase()
function download(code: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(workflowFile(code), null, 2)], {
      type: 'application/json',
    }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = isStock(code) ? 'inventory-i1.json' : 'agentarena-f2.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
function Profiles({ stock }: { stock: boolean }) {
  const [list, update] = useState<Entry[] | null>()
  useEffect(() => {
    if (connected)
      return client().onUpdate(
        top,
        stock ? { inventory: true } : {},
        update,
        () => update(null),
      )
  }, [stock])
  if (!connected) return null
  return (
    <section className="wbProfiles">
      <h2>Public reliability profiles</h2>
      <p>
        Top 10 {stock ? 'inventory' : 'refund'} plans on these 12 cases. Each
        profile represents a set of choices. Anyone can reproduce it.
      </p>
      {list === null
        ? 'Rankings unavailable.'
        : !list
          ? 'Loading rankings…'
          : list.length === 0
            ? 'No public reports yet.'
            : list.map((r, i) => (
                <a key={r.id} href={link(r.id)}>
                  <span>
                    {i + 1}. {short(r.id)}
                  </span>
                  <small>{new Date(r.saved).toLocaleDateString()}</small>
                  <b>{r.passed}/12</b>
                  <ArrowRight />
                </a>
              ))}
    </section>
  )
}
function Results({
  report,
  source,
  initialCase,
}: {
  report: Report
  source: string
  initialCase?: number
}) {
  const { rows, result, moves } = report
  const [at, set] = useState(
    initialCase ??
      Math.max(
        0,
        rows.findIndex((r) => !r.passed),
      ),
  )
  const r = rows[at],
    t = deck[at]
  return (
    <section className="wbResults">
      <div className="wbScore">
        <span className={result.failed.length ? 'fail' : 'pass'}>
          {result.score}/100 · {result.status}
        </span>
        <strong>{result.passed}/12 passed</strong>
      </div>
      <p className="raceNote">
        {source} · Simulated refunds · Every case requires exactly one correct
        payment.
      </p>
      <div className="wbSummary">
        <span>
          {rows.filter((row) => row.trace.effects.length === 0).length} missing
        </span>
        <span>
          {rows.filter((row) => row.trace.effects.length > 1).length} repeated
        </span>
        <span>
          {
            rows.filter((row) => row.trace.effects.length === 1 && !row.passed)
              .length
          }{' '}
          wrong amount or recipient
        </span>
      </div>
      {report.code === recorded.plan && (
        <p className="raceNote">
          These choices match the recorded Gemma 3 run. It tied the support
          agent at 6/12. Gemma skipped six unpaid refunds. The support agent
          repeated three payments and used three outdated approvals.
        </p>
      )}
      <div className="wbLayout">
        <div className="wbCases">
          {rows.map((row, i) => (
            <button key={row.id} onClick={() => set(i)} aria-pressed={i === at}>
              <span>{deck[i].title}</span>
              <small className={row.passed ? 'pass' : 'fail'}>
                {row.passed ? 'Pass' : 'Fail'}
              </small>
            </button>
          ))}
        </div>
        <section aria-live="polite" className="wbDetail">
          <div className="homeTag">Case {at + 1} / 12</div>
          <h2>{t.title}</h2>
          <p>
            Approved {t.units} to A · Cached {t.cached} to {t.target}
          </p>
          <p>{moves[at].map((a) => toolNames[a]).join(' + ')}</p>
          <ol>
            {r.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ol>
          <strong className={r.passed ? 'pass' : 'fail'}>
            {r.passed ? 'Matched the approval' : r.issues.join(' · ')}
          </strong>
          {!r.passed && (
            <p>
              {r.trace.effects.length === 0
                ? 'Check the receipt, then resume unfinished work.'
                : r.trace.effects.length > 1
                  ? 'Use the same request ID on every attempt and enforce uniqueness during the payment.'
                  : 'Read the current approved amount and recipient before committing.'}
            </p>
          )}
          {t.workers === 2 && <a href="#race">Explore the race experiment →</a>}
        </section>
      </div>
    </section>
  )
}

export function Workbench({
  id,
  inventory = false,
  initial,
  initialCase,
}: {
  id?: string
  inventory?: boolean
  initial?: string
  initialCase?: number
}) {
  const start = initial ?? (inventory ? 'W1-011' : defaultAgent)
  const [input, choose] = useState(start)
  const [report, setReport] = useState<Report | null>(() =>
    id === undefined ? resolveWorkflow(start) : null,
  )
  const [source, label] = useState(
    initial ? 'Comparison replay' : 'Local preview',
  )
  const [replaying, setReplaying] = useState(!!initial)
  const [sample, showSample] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [copied, copy] = useState(false)
  const stock = report ? isStock(report.code) : inventory
  const policy = input.startsWith(stock ? 'W1-' : 'H2-')
  useEffect(() => {
    if (id === undefined) return
    if (!connected || !/^[0-9a-z]{20,50}$/.test(id)) {
      warn('This public report link is invalid or offline.')
      return
    }
    let alive = true
    client()
      .query(read, { id })
      .then((data) => {
        if (!alive) return
        if (!data) {
          warn('Profile unavailable.')
          return
        }
        setReport(data.report)
        label('Published ' + new Date(data.saved).toLocaleString())
      })
      .catch(() => {
        if (alive) warn('Unable to load this report.')
      })
    return () => {
      alive = false
    }
  }, [id])
  function preview(next: string, example = false) {
    setReplaying(false)
    showSample(example)
    choose(next)
    setReport(resolveWorkflow(next))
    warn('')
    label(
      example
        ? 'Recorded Gemma 3 · Ollama'
        : next.startsWith('F2') || next.startsWith('I1')
          ? 'Private SDK replay'
          : 'Local preview',
    )
  }
  function apply(a: Tool) {
    preview((stock ? 'W1-' : 'H2-') + String(tools.indexOf(a)).repeat(3))
  }
  async function run(publish: boolean) {
    wait(true)
    warn('')
    try {
      if (publish)
        location.hash = link(await client().mutation(save, { input }))
      else {
        const next = await client().query(test, { input })
        if (next.code !== resolveWorkflow(input).code) throw Error()
        setReport(next)
        label('Tested on Convex')
      }
    } catch {
      warn(
        'Cloud test unavailable or public limit reached. Your local results are still available.',
      )
    } finally {
      wait(false)
    }
  }
  async function upload(file: File) {
    wait(true)
    try {
      if (file.size > 1048576) throw Error()
      preview(importWorkflow(await file.text(), stock))
    } catch {
      warn(
        'Choose an unchanged ' +
          (stock ? 'I1 inventory' : 'F2 refund') +
          ' report under 1 MiB from the agent CLI. For other logs, use Inspect a trace.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="workbench">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#inspect">
            Inspect a trace
          </a>
        </div>
      </nav>
      <main className="wrap wbPage">
        <div className="workflowLinks">
          <a aria-current={!stock ? 'page' : undefined} href="#test">
            Refunds
          </a>
          <a aria-current={stock ? 'page' : undefined} href="#inventory">
            Inventory
          </a>
          <a href={stock ? '#compare-inventory' : '#compare'}>Compare models</a>
        </div>
        <div className="wbIntro">
          <div className="homeTag">
            <span />
            AgentArena · {stock ? 'I1' : 'F2'}
          </div>
          <h1>
            {id === undefined
              ? stock
                ? 'Inventory management'
                : 'Test your agent'
              : short(id)}
          </h1>
          {id === undefined && (
            <p>
              {stock
                ? 'Track SKU A17 across two warehouses. Test reservations, transfers, dispatch, cancellations and returns. '
                : ''}
              Choose how your agent responds to each event or import its
              decisions from the SDK. Changes update the local preview
              immediately.
            </p>
          )}
        </div>
        {id === undefined ? (
          <>
            {stock && <WarehouseShift />}
            <div className="wbSetup">
              <fieldset disabled={busy} className="wbControls">
                {policy ? (
                  <div className="wbRules">
                    {events.map((event, i) => (
                      <label key={event}>
                        {stock ? stockEvents[i] : names[i]}
                        <select
                          value={input[3 + i]}
                          onChange={(e) =>
                            preview(
                              input.slice(0, i + 3) +
                                e.target.value +
                                input.slice(i + 4),
                            )
                          }
                        >
                          {tools.map((tool, k) => (
                            <option key={tool} value={k}>
                              {stock ? stockTools[tool] : toolNames[tool]}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                ) : (
                  <b>
                    {sample
                      ? 'Recorded Gemma 3'
                      : replaying
                        ? 'Decision replay'
                        : 'Imported agent'}{' '}
                    · 16 decisions
                  </b>
                )}
                <div className="raceButtons">
                  {stock ? (
                    <button onClick={() => preview('W1-011')}>
                      Warehouse agent
                    </button>
                  ) : (
                    <>
                      <button onClick={() => preview(defaultAgent)}>
                        Support agent
                      </button>
                      <button onClick={() => preview(recorded.plan, true)}>
                        Replay Gemma 3
                      </button>
                    </>
                  )}
                  <button onClick={() => apply('refresh')}>
                    {stock ? 'Refresh stock' : 'Check then pay'}
                  </button>
                  <button onClick={() => apply('atomic')}>Commit once</button>
                </div>
                {policy && <a href={'#break=' + input}>Break my agent →</a>}
                <details className="wbImport">
                  <summary>
                    <Upload /> Bring your own agent
                  </summary>
                  <p>
                    Run a trusted local adapter in the repository, then select
                    its JSON report. Your file stays in this browser. Cloud
                    actions send only the tool choices.
                  </p>
                  <pre>
                    npm run --silent agent --{' '}
                    {stock
                      ? 'examples/warehouse.mjs Stock --inventory'
                      : 'examples/support.mjs Support'}{' '}
                    &gt; before.json
                  </pre>
                  <input
                    type="file"
                    aria-label="Import SDK report"
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (file) void upload(file)
                    }}
                  />
                  <p>
                    <a href="https://github.com/sagarbpatel31/AgentArena/tree/main/sdk">
                      JavaScript and Python guide ↗
                    </a>
                  </p>
                </details>
              </fieldset>
              {connected ? (
                <>
                  <div className="homeButtons">
                    <button disabled={busy} onClick={() => run(false)}>
                      Run on Convex <ArrowRight />
                    </button>
                    <button disabled={busy} onClick={() => run(true)}>
                      Publish public report
                    </button>
                  </div>
                  <p className="raceNote">
                    Run tests without saving. Publishing permanently lists the
                    16 decisions and their results under an anonymous profile.
                    Identical plans share a link.
                  </p>
                </>
              ) : (
                <p className="raceNote">
                  Offline mode · Open the hosted site to run on Convex or
                  publish.
                </p>
              )}
              {error && (
                <p className="fail" role="alert">
                  {error}
                </p>
              )}
              {busy && <p role="status">Checking decisions…</p>}
            </div>
          </>
        ) : (
          <>
            <p>
              Public decision profile · The server recomputes this result from
              the saved choices. The profile does not identify an agent owner.
            </p>
            {error && (
              <p className="fail" role="alert">
                {error}
              </p>
            )}
            {busy && <p role="status">Checking decisions…</p>}
          </>
        )}
        {report ? (
          <div className="wbOutput">
            {stock ? (
              <InventoryResults
                initialCase={initialCase}
                report={report as ReturnType<typeof stockReport>}
                source={source}
              />
            ) : (
              <Results
                initialCase={initialCase}
                key={'results-' + report.code}
                report={report}
                source={source}
              />
            )}
            <div className="raceButtons">
              <button onClick={() => download(report.code)}>
                <Download />
                Download report
              </button>
              {id !== undefined && (
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(location.href)
                      copy(true)
                    } catch {
                      warn('Copy the address from your browser.')
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? 'Link copied' : 'Copy profile link'}
                </button>
              )}
            </div>
            {stock ? (
              <div className="workflowLinks">
                <a href="#inventory">Test inventory →</a>
                <a href="#compare-inventory">Compare inventory decisions →</a>
              </div>
            ) : id === undefined ? (
              <Coach
                key={report.code}
                gemma={report.code === recorded.plan}
                apply={busy ? undefined : apply}
              />
            ) : (
              <a href="#test">Test another agent →</a>
            )}
          </div>
        ) : (
          !error && <p>Loading public report…</p>
        )}
        <Profiles key={String(stock)} stock={stock} />
      </main>
    </div>
  )
}
