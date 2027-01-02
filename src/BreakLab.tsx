import { RepairPanel } from './RepairPanel'
import { useState, useRef, useEffect } from 'react'
import { ArrowRight, Check, X, ScanSearch } from 'lucide-react'
import { Brand } from './Challenge'
import { inspect, validPolicy, type Inspection } from './breaker'
import './break.css'

export function Score({
  label,
  score,
  total,
}: {
  label: string
  score: number
  total: number
}) {
  return (
    <div className={'brScore ' + (score === total ? 'good' : 'bad')}>
      <span>{label}</span>
      <strong>
        {score}/{total}
      </strong>
      <div aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < score ? 'fill' : ''} />
        ))}
      </div>
    </div>
  )
}
export function Evidence({
  row,
  stock,
}: {
  row: Inspection['faults'][number]
  stock: boolean
}) {
  const { trace, issues, passed } = row
  const task = trace.tasks[0]
  const units = stock ? ' units' : ' credits'
  return (
    <div className="brTrace">
      <b className={passed ? 'good' : 'bad'}>
        {passed ? 'Passed' : issues.join(' · ')}
      </b>
      <p>
        Expected {task.units}
        {units} → {task.targets[0]}
      </p>
      {row.notes.map((n, i) => (
        <div key={i}>{n}</div>
      ))}
      <strong>
        Recorded {trace.effects.reduce((s, e) => s + e.units, 0)}
        {units} in {trace.effects.length}{' '}
        {trace.effects.length === 1 ? 'write' : 'writes'}
      </strong>
    </div>
  )
}
function Lab({ r }: { r: Inspection }) {
  const [started, start] = useState(false)
  const [verified, verify] = useState<Inspection>()
  const step = verified ? 2 : started ? 1 : 0
  const [selected, pick] = useState(() =>
    Math.max(
      0,
      r.faults.findIndex((f) => (r.hidden ? f.hidden : !f.passed)),
    ),
  )
  const scores = useRef<HTMLDivElement>(null)
  const repair = useRef<HTMLElement>(null)
  useEffect(() => {
    if (step === 1) scores.current?.focus()
    if (step === 2) repair.current?.focus()
  }, [step])
  const row = r.faults[selected]
  return (
    <main className="wrap brLab">
      <div className="brIntro">
        <div className="brActions">
          {['Refunds', 'Inventory'].map((name, i) => (
            <a
              key={name}
              aria-current={r.stock === !!i ? 'page' : undefined}
              href={'#break=' + (i ? 'W1' : 'H2') + r.rule.slice(2)}
            >
              {name}
            </a>
          ))}
        </div>
        <h1>Break my agent</h1>
        <p>
          Can two workers safely handle the same {r.stock ? 'order' : 'refund'}?
          Replay each single-worker test with a second worker starting at the
          same time.
        </p>
      </div>
      <ol className="brSteps" aria-label="Walkthrough">
        {['Test', 'Inspect', 'Verify'].map((label, i) => (
          <li
            key={label}
            aria-current={step === i ? 'step' : undefined}
            className={step >= i ? 'active' : ''}
          >
            {i < step ? <Check /> : '0' + (i + 1)} {label}
          </li>
        ))}
      </ol>
      <section className="brPanel">
        <div className="brTop">
          <b>{r.rule}</b>
          <a href={r.stock ? '#inventory' : '#test'}>Choose other rules →</a>
        </div>
        <div className="brGrid">
          {r.decisions.map((d) => (
            <div key={d.event}>
              <small>{d.event}</small>
              <strong>{d.label}</strong>
            </div>
          ))}
        </div>
        <div
          className={'brGrid' + (step === 0 ? ' brPending' : '')}
          aria-live="polite"
          ref={scores}
          tabIndex={-1}
        >
          <Score label="Original tests" score={r.original} total={12} />
          {step > 0 ? (
            <Score label="Two-worker tests" score={r.hardened} total={8} />
          ) : (
            <div className="brWaiting">
              Two-worker tests<strong>8 queued</strong>
            </div>
          )}
          {step > 0 && (
            <div>
              <span>New failures</span>
              <strong className={r.hidden ? 'bad' : 'good'}>{r.hidden}</strong>
              {!r.stock && <span>{r.excess} extra credits</span>}
            </div>
          )}
        </div>
        <div className="brActions brStart">
          {step === 0 && (
            <button
              className="brPrimary"
              onClick={() => (r.passed ? verify(r) : start(true))}
            >
              <ScanSearch />
              Run 8 race tests
              <ArrowRight />
            </button>
          )}
          {step === 1 && (
            <button
              className="brPrimary"
              onClick={() => repair.current?.focus()}
            >
              Review repair <ArrowRight />
            </button>
          )}
          <a href={'#arena=' + r.rule}>Play audience battle →</a>
        </div>
      </section>
      {step === 0 ? (
        <section className="brPanel brQueue" aria-label="Upcoming race tests">
          <div className="brTop">
            <h2>Test queue</h2>
            <b>2 workers per case</b>
          </div>
          <ol>
            {r.faults.map((f, i) => (
              <li key={f.id}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                {f.title}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <>
          <section className="brPanel">
            <div className="brTop">
              <h2>Race replay</h2>
              <span>Choose a case</span>
            </div>
            <div className="brCases">
              {r.faults.map((f) => (
                <button
                  key={f.id}
                  aria-label={f.title + ' ' + (f.passed ? 'passed' : 'failed')}
                  aria-pressed={f.index === selected}
                  onClick={() => pick(f.index)}
                  className={f.passed ? 'good' : 'bad'}
                >
                  {f.index + 1}
                  {f.passed ? <Check /> : <X />}
                </button>
              ))}
            </div>
            <h3>
              {row.title} ·{' '}
              {row.hidden ? 'Passed before, failed here' : row.event}
            </h3>
            <div className={step === 2 ? 'brSplit' : ''}>
              <div>
                {step === 2 && <h3>Before · {r.rule}</h3>}
                <Evidence row={row} stock={r.stock} />
              </div>
              {verified && (
                <div>
                  <h3>Retest · {verified.rule}</h3>
                  <Evidence row={verified.faults[selected]} stock={r.stock} />
                </div>
              )}
            </div>
          </section>
          <RepairPanel
            before={r}
            panel={repair}
            verified={verified}
            onVerified={verify}
          />
        </>
      )}
    </main>
  )
}
export function BreakLab({ rule }: { rule: string }) {
  return (
    <div className="workbench breaker">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#home">
            Home
          </a>
        </div>
      </nav>
      {validPolicy(rule) ? (
        <Lab r={inspect(rule)} />
      ) : (
        <main className="wrap">
          <p role="alert">
            This lab needs a three-rule policy. Recorded decisions cannot
            predict an extra worker.
          </p>
          <a href="#break">Try the example →</a>
        </main>
      )}
    </div>
  )
}
