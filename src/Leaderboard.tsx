import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Trophy,
  Upload,
  X,
} from 'lucide-react'
import { Brand } from './Challenge'
import {
  controls,
  decodeSuite,
  defaultStrategy,
  describe,
  strategyFromMoves,
  stress,
  type Strategy,
} from './stress'
import type { Move } from './duel'
import {
  parseSuite,
  rank,
  report,
  verdict,
  markdown,
  type Suite,
} from './reliability'
import { limit } from './trace.mjs'
import recorded from '../examples/duel.json'
import before from '../examples/before.json'
import after from '../examples/after.json'
import './reliability.css'

const sample = [before, after].map((s) => parseSuite(JSON.stringify(s)))
function replay(guards: number, shared?: Strategy) {
  const choices = [
    defaultStrategy,
    strategyFromMoves(recorded as Move[], 0),
    strategyFromMoves(recorded as Move[], 1),
  ]
  if (shared) choices.push(shared)
  return choices.map((choice, i) => {
    const run = stress(choice, guards)
    return {
      name: ['Retry bot', 'Llama 3.1', 'Gemma 3', 'Your strategy'][i],
      version: 1 as const,
      code: run.code,
      cases: run.current.cases.map((c) => ({
        id: 'refunds-' + c.faults,
        trace: c.trace,
      })),
    }
  })
}

function save(file: string, content: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([content], {
      type: file.endsWith('json') ? 'application/json' : 'text/markdown',
    }),
  )
  a.download = 'agentarena-' + file
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

function Board({ runs, demo }: { runs: Suite[]; demo: boolean }) {
  const [pair, setPair] = useState([0, demo && runs.length === 4 ? 3 : 1])
  const [focus, setFocus] = useState<number>()
  const [strict, setStrict] = useState(false)
  const scores = useMemo(() => rank(runs), [runs])
  const result = useMemo(
    () => report(runs[pair[0]], runs[pair[1]], strict),
    [runs, pair, strict],
  )
  const issue =
    result.cases.find((c) => c.regression) ??
    result.cases.find((c) => !c.passed)
  const first = runs[0].cases.findIndex((c) => c.id === issue?.id)
  const selected = focus ?? Math.max(0, first)
  const describeCase = (i: number) => (demo ? describe(i) : runs[0].cases[i].id)
  function choose(slot: number, index: number) {
    const next = pair.slice()
    if (pair[1 - slot] === index) next[1 - slot] = pair[slot]
    next[slot] = index
    setPair(next)
    setFocus(undefined)
  }
  return (
    <>
      <section className="rb-board" aria-label="Rankings">
        {scores.map((s) => (
          <div className="rb-row" key={s.name}>
            <div className="rb-name">
              <b>#{s.place}</b>
              <strong>{s.name}</strong>
            </div>
            <div className="rb-stat">
              <strong>
                {s.passed}/{s.cases.length}
              </strong>{' '}
              cases
            </div>
            <div className="rb-stat">
              <strong>
                {s.valid}/{s.total}
              </strong>{' '}
              tasks
            </div>
            <div
              className={s.cases.length <= 2 ? 'rb-grid rb-named' : 'rb-grid'}
            >
              {s.cases.map((c, i) => (
                <button
                  key={c.id}
                  title={describeCase(i)}
                  aria-label={
                    s.name +
                    ' · ' +
                    describeCase(i) +
                    (c.passed ? ' passed' : ' failed')
                  }
                  aria-pressed={selected === i}
                  className={c.passed ? 'rb-pass' : 'rb-fail'}
                  onClick={() => {
                    if (!pair.some((n) => runs[n].name === s.name))
                      choose(
                        1,
                        runs.findIndex((r) => r.name === s.name),
                      )
                    setFocus(i)
                  }}
                >
                  {c.passed ? <Check /> : <X />}
                  {s.cases.length <= 2 && <span>{c.id}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="rb-detail">
          <div className="rb-label">
            Case {selected + 1} · {describeCase(selected)}
          </div>
          <div className="rb-evidence">
            {scores.map((s) => {
              const run = runs.find((r) => r.name === s.name)!
              const c = s.cases[selected]
              return (
                <div key={s.name}>
                  <b>{s.name}</b>
                  <p>
                    {c.valid}/{c.total} correct · {c.unexpected} unplanned ·{' '}
                    {c.duplicates} duplicates
                  </p>
                  {demo && 'code' in run && (
                    <a
                      className="green"
                      href={'#stress=' + run.code + '.' + selected}
                    >
                      Replay case <ArrowRight />
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
      <p>
        Ranked by passing cases, then correct tasks, fewer unplanned writes and
        fewer duplicate targets. Equal results share a rank. Select a check or
        cross to inspect a case.
      </p>
      <section className="rb-report">
        <div className="rb-flex">
          <h2>Regression report</h2>
          <div className="rb-actions">
            <button onClick={() => save('report.md', markdown(result))}>
              <Download />
              Markdown
            </button>
            <button
              onClick={() =>
                save('report.json', JSON.stringify(result, null, 2))
              }
            >
              <Download />
              JSON
            </button>
          </div>
        </div>
        <div className="rb-controls">
          {['Baseline', 'Candidate'].map((name, i) => (
            <label key={name}>
              {name}
              <select
                value={pair[i]}
                onChange={(e) => choose(i, Number(e.target.value))}
              >
                {runs.map((s, n) => (
                  <option key={s.name} value={n}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={strict}
              onChange={(e) => setStrict(e.target.checked)}
            />{' '}
            Require every case to pass
          </label>
        </div>
        <div
          role="status"
          className={'rb-status ' + (result.blocked ? 'rb-fail' : 'rb-pass')}
        >
          <strong>
            {result.blocked ? 'Blocked' : 'Accepted'} · {verdict(result)}
          </strong>
          <span>
            {result.failed} of {result.cases.length} currently failing
          </span>
        </div>
        <details className="rb-readiness">
          <summary>
            Deployment readiness · {result.readiness.score}/100 ·{' '}
            {result.readiness.status}
          </summary>
          <p>
            Candidate passed {result.readiness.passed}/
            {result.readiness.expected} cases. The score rounds the percentage
            down. All cases must pass and at least six are required for review.
            An unchanged failure can still block deployment.
          </p>
          {result.readiness.fixes.map((f) => (
            <p key={f}>{f}</p>
          ))}
        </details>
        {result.cases.map((c, i) => (
          <details key={c.id} open={c.regression || undefined}>
            <summary>
              <b
                className={c.regression ? 'rb-red' : c.passed ? 'rb-green' : ''}
              >
                {c.regression
                  ? 'Regression'
                  : c.passed
                    ? 'Passed'
                    : 'Still failing'}
              </b>{' '}
              {demo ? describe(i) : c.id}
            </summary>
            {c.fixed.length > 0 && (
              <p className="rb-green">Fixed · {c.fixed.join(', ')}</p>
            )}
            {c.regressed.length > 0 && (
              <p className="rb-red">New failure · {c.regressed.join(', ')}</p>
            )}
            {c.unresolved.length > 0 && (
              <p>Unresolved · {c.unresolved.join(', ')}</p>
            )}
            {c.worse.map((s) => (
              <p className="rb-red" key={s}>
                {s}
              </p>
            ))}
            {c.failures.map((s) => (
              <p key={s}>{s}</p>
            ))}
            {c.passed && !c.fixed.length && (
              <p>All expected tasks passed in both runs.</p>
            )}
            {c.excess > 0 && <p>Excess units · {c.excess}</p>}
          </details>
        ))}
      </section>
    </>
  )
}

export function Reliability({
  code = null,
  sampleFirst = false,
}: {
  code?: string | null
  sampleFirst?: boolean
}) {
  const shared = useMemo(() => {
    if (code === null) return
    try {
      return decodeSuite(code)
    } catch {
      return
    }
  }, [code])
  const [mask, setMask] = useState(shared?.guards ?? 0)
  const [custom, setCustom] = useState<Suite[] | undefined>(
    sampleFirst ? sample : undefined,
  )
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [batch, setBatch] = useState(0)
  const runs = useMemo(
    () => custom ?? replay(mask, shared?.strategy),
    [custom, mask, shared],
  )
  async function load(files: File[]) {
    setBusy(true)
    setProblem('')
    try {
      if (files.length < 2 || files.length > 8)
        throw Error('Select 2–8 files together.')
      if (files.some((f) => f.size > limit))
        throw Error('Each file must be 1 MiB or smaller.')
      const suites = await Promise.all(
        files.map(async (f, i) => parseSuite(await f.text(), 'Run-' + (i + 1))),
      )
      rank(suites)
      setBatch((n) => n + 1)
      setCustom(suites)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="challenge reliability">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#demo">
            <ArrowLeft /> Diagnosis
          </a>
          <a href="#stress">Stress test</a>
        </div>
      </nav>
      <main className="wrap">
        <div className="rb-label">
          <Trophy /> AgentArena · Benchmarks{' '}
          <a className="green right" href="#battle">
            Agent battles <ArrowRight />
          </a>
        </div>
        <h1>
          Reliability <em>leaderboard</em>
        </h1>
        <p className="rb-lede">
          Compare agents on the same tasks. Catch failures a total score can
          hide.
        </p>
        <div className="rb-actions rb-tabs">
          <button
            disabled={busy}
            aria-pressed={!custom}
            onClick={() => {
              setProblem('')
              setCustom(undefined)
            }}
          >
            Refund benchmark
          </button>
          <button
            disabled={busy}
            aria-pressed={custom === sample}
            onClick={() => {
              setProblem('')
              setCustom(sample)
            }}
          >
            Hidden regression
          </button>
          <label>
            <Upload />
            Compare files
            <input
              type="file"
              disabled={busy}
              multiple
              accept="application/json,.json"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                if (files.length) void load(files)
              }}
            />
          </label>
        </div>
        {code !== null && !shared && (
          <p role="alert" className="rb-red">
            Invalid strategy link. Showing the standard benchmark.
          </p>
        )}
        {problem && (
          <p role="alert" className="rb-red">
            {problem} Previous results are still shown.
          </p>
        )}
        <div className="rb-intro">
          {!custom ? (
            <>
              <p>
                Eight fault combinations reuse four recorded decisions per
                model. Retry bot is scripted. These are simulated outcomes.
                {shared && (
                  <>
                    <br />
                    Shared decisions · {code} · All rows use{' '}
                    {controls
                      .filter((c) => mask & c.bit)
                      .map((c) => c.guard)
                      .join(', ') || 'no safeguards'}
                    .
                  </>
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={mask === 7}
                  onChange={(e) => setMask(e.target.checked ? 7 : 0)}
                />{' '}
                Apply all safeguards
              </label>
            </>
          ) : (
            <p>
              {custom === sample
                ? 'Both builds pass one of two cases. The new build fixes a double refund but drops a receipt. See the report below.'
                : 'Local comparison · Labels come from suite files. Single traces are numbered in selection order. Files stay in this tab.'}
            </p>
          )}
        </div>
        <Board
          key={!custom ? 'demo' : custom === sample ? 'sample' : batch}
          runs={runs}
          demo={!custom}
        />
        <section className="rb-sdk">
          <h2>Bring your own agent</h2>
          <p>
            Record approved tasks first, then log every confirmed write. Use
            Compare files with 2–8 matching v2 traces or named v1 suites, up to
            1 MiB each. Scoring runs locally.
          </p>
          <pre>
            {
              'python3 sdk/example.py > before.json\nnode sdk/example.mjs > after.json\nnpm run regression -- before.json after.json'
            }
          </pre>
          <a
            className="green"
            href="https://github.com/sagarbpatel31/AgentArena/tree/main/sdk"
            target="_blank"
            rel="noreferrer"
          >
            Python and JavaScript SDK <ArrowRight />
          </a>
        </section>
      </main>
    </div>
  )
}
