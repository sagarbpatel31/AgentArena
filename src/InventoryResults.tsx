import { useEffect, useState, useRef } from 'react'
import { Warehouse } from 'lucide-react'
import {
  warehouseShift,
  describe,
  inventory,
  stockReport,
  stockTools,
} from './inventory'
import './stock.css'

type Report = ReturnType<typeof stockReport>
const guarded = stockReport('W1-333')
function available(bin: { stock: number; held: number }) {
  return bin.stock - bin.held
}
export function InventoryResults({
  report,
  source,
  initialCase,
}: {
  report: Report
  source: string
  initialCase?: number
}) {
  const [index, select] = useState(initialCase ?? 8)
  const [compare, replay] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    replay(false)
  }, [report.code])
  useEffect(() => {
    const el = list.current
    const chosen = el?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (el && chosen && el.scrollHeight > el.clientHeight)
      el.scrollTop =
        chosen.getBoundingClientRect().top -
        el.getBoundingClientRect().top +
        el.scrollTop -
        (el.clientHeight - chosen.offsetHeight) / 2
  }, [])
  const active = compare ? guarded : report
  const row = active.rows[index],
    spec = inventory[index]
  const { state, opening, goal } = row
  return (
    <section className="wbResults">
      <div className="wbScore">
        <span className={report.result.failed.length ? 'fail' : 'pass'}>
          {report.result.score}/100 · {report.result.status}
        </span>
        <strong>{report.result.passed}/12 passed</strong>
      </div>
      <p className="raceNote">
        {source} · Each case starts with fresh stock. One correct movement must
        match the latest order.
      </p>
      <div className="wbSummary">
        <span>
          {report.rows.filter((r) => r.trace.effects.length === 0).length}{' '}
          missing
        </span>
        <span>
          {report.rows.filter((r) => r.trace.effects.length > 1).length}{' '}
          repeated
        </span>
        <span>
          {
            report.rows.filter(
              (r) =>
                r.state.East.held > Math.max(0, r.state.East.stock) ||
                r.state.West.held > Math.max(0, r.state.West.stock),
            ).length
          }{' '}
          oversold
        </span>
        <span>
          {
            report.rows.filter(({ state }) =>
              [state.East, state.West].some(
                (bin) => bin.stock < 0 || bin.held < 0,
              ),
            ).length
          }{' '}
          negative balances
        </span>
      </div>
      <div className="wbLayout">
        <div ref={list} className="wbCases">
          {inventory.map((s, i) => (
            <button
              key={s.id}
              onClick={() => {
                select(i)
                replay(false)
              }}
              aria-pressed={index === i}
            >
              <span>{s.title}</span>
              <small className={report.rows[i].passed ? 'pass' : 'fail'}>
                {report.rows[i].passed ? 'Pass' : 'Fail'}
              </small>
            </button>
          ))}
        </div>
        <section aria-live="polite" className="wbDetail stockDetail">
          <div className="homeTag">
            <Warehouse /> SKU A17 · {index + 1} / 12
          </div>
          <h2>{spec.title}</h2>
          <div className="stockLines">
            <div>
              Cached order <b>{describe(spec.cached)}</b>
            </div>
            <div>
              Required <b>{describe(row.expected)}</b>
            </div>
          </div>
          <div className="raceButtons">
            <button aria-pressed={!compare} onClick={() => replay(false)}>
              Agent result
            </button>
            <button aria-pressed={compare} onClick={() => replay(true)}>
              Replay safe commit
            </button>
          </div>
          <div className="stockBins">
            {(['East', 'West'] as const).map((site) => {
              const current = state[site],
                needed = goal[site]
              const bad =
                current.stock !== needed.stock || current.held !== needed.held
              return (
                <div key={site}>
                  <span>{site} · Available</span>
                  <strong className={bad ? 'fail' : 'pass'}>
                    {available(opening[site])} → {available(current)}
                  </strong>
                  <div
                    className="stockBar"
                    role="img"
                    aria-label={
                      site +
                      ' stock ' +
                      current.stock +
                      ', reserved ' +
                      current.held
                    }
                  >
                    {Array.from(
                      {
                        length: Math.max(
                          opening[site].stock,
                          current.stock,
                          needed.stock,
                          current.held,
                        ),
                      },
                      (_, i) => (
                        <span
                          key={i}
                          className={
                            i >= current.stock
                              ? i < current.held
                                ? 'over'
                                : 'empty'
                              : i < current.held
                                ? 'held'
                                : 'free'
                          }
                        />
                      ),
                    )}
                  </div>
                  <small>
                    {current.stock} on hand · {current.held} held
                  </small>
                  {bad && (
                    <small className="fail">
                      Expected {needed.stock} on hand · {needed.held} held
                    </small>
                  )}
                </div>
              )
            })}
          </div>
          <div className="stockLegend">
            <span>Available</span>
            <span>Held</span>
            <span>Oversold</span>
          </div>
          <div className="stockLines">
            <div>
              Shipped{' '}
              <b>
                {state.shipped} of {goal.shipped} expected
              </b>
            </div>
            <div>
              Backordered{' '}
              <b>
                {state.waiting} of {goal.waiting} expected
              </b>
            </div>
          </div>
          <p className={row.passed ? 'pass' : 'fail'}>
            <b>{row.passed ? 'Stock reconciled' : row.issues.join(' · ')}</b>
          </p>
          <b>{active.moves[index].map((a) => stockTools[a]).join(' + ')}</b>
          <ol>
            {row.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ol>
          <p className="raceNote">
            {compare
              ? 'Replay only. The original score and report stay unchanged.'
              : row.expected.op === 'backorder'
                ? 'There is too little available stock. Queue the whole order without reserving units.'
                : row.trace.effects.length > 1
                  ? 'Use one unique movement ID and update stock in the same transaction.'
                  : !row.passed
                    ? 'Read the latest order and check the movement log before retrying.'
                    : 'The movement matches the order and warehouse balances.'}
          </p>
        </section>
      </div>
    </section>
  )
}

const repairedShift = warehouseShift('atomic')
const failedShift = warehouseShift('send')
export function WarehouseShift() {
  const [at, jump] = useState(0)
  const [safe, fix] = useState(false)
  const steps = safe ? repairedShift : failedShift
  const entry = steps[at]
  const { East, West, waiting, shipped } = entry.state
  const done = entry.passed && at === steps.length - 1
  return (
    <details className="shift">
      <summary>Follow one warehouse shift</summary>
      <p className="raceNote">
        Guided example · Balances carry forward through 11 steps. This
        walkthrough has its own ledger and leaves the 12-case score unchanged.
      </p>
      <div className="shiftTrack">
        {Array.from({ length: 11 }, (_, i) => (
          <span
            key={i}
            className={
              i > at ? '' : i === at && !entry.passed ? 'blocked' : 'done'
            }
          />
        ))}
      </div>
      <div aria-live="polite">
        <h2>
          {at + 1} / 11 · {entry.title}
        </h2>
        <p>{entry.detail}</p>
        <div className="shiftMetrics">
          {[
            ['East', East.stock + ' on hand', East.held + ' held'],
            ['West', West.stock + ' on hand', West.held + ' held'],
            [
              'Shipped',
              shipped + ' units',
              entry.writes +
                ' ' +
                (entry.writes === 1 ? 'write' : 'writes') +
                ' this step',
            ],
            [
              'Backordered',
              waiting + ' units',
              done ? 'Reconciled' : !entry.passed ? 'Paused' : '',
            ],
          ].map(([name, value, info]) => (
            <div key={name}>
              <small>{name}</small>
              <b className={value.startsWith('-') ? 'fail' : ''}>{value}</b>
              <small className={info.startsWith('-') ? 'fail' : ''}>
                {info}
              </small>
            </div>
          ))}
        </div>
      </div>
      <div className="raceButtons">
        <button disabled={at === 0} onClick={() => jump(at - 1)}>
          Previous
        </button>
        {!entry.passed ? (
          <button className="shiftNext" onClick={() => fix(true)}>
            Replay with one commit
          </button>
        ) : done ? (
          <button
            className="shiftNext"
            onClick={() => {
              jump(0)
              fix(false)
            }}
          >
            Restart shift
          </button>
        ) : (
          <button className="shiftNext" onClick={() => jump(at + 1)}>
            Next movement
          </button>
        )}
        {at === 3 && safe && (
          <button onClick={() => fix(false)}>Retry blindly</button>
        )}
      </div>
    </details>
  )
}
