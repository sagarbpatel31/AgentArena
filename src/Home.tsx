import { useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  X,
  Package,
  Boxes,
  Receipt,
  FileQuestion,
  ShieldCheck,
  CopyPlus,
  ChartNoAxesColumn,
  BookOpen,
  CircleCheck,
  Menu,
  TimerReset,
  Coins,
  ReceiptText,
  RotateCcw,
  Swords,
  Terminal,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import { Brand } from './Challenge'
import { review } from './incident'
import { validateDeck, type Action } from './battle'
import capture from '../examples/refund-retest.json'
import { stockReport } from './inventory'
import './home.css'

const game = {
  names: capture.names,
  deck: validateDeck(capture.deck),
  moves: capture.baseline as Action[][],
}
const steps = [
  {
    title: 'One refund. Two payments.',
    description:
      'Gemma retried a successful payment after a timeout. The customer received 150 credits instead of 75.',
    label: 'Original run',
    action: 'Try a clearer prompt',
    data: review(game),
  },
  {
    title: 'Same refund. Same mistake.',
    description:
      'We gave both models clearer instructions and ran the same six cases again. All 12 decisions stayed the same.',
    label: 'Prompt retest',
    action: 'Check for a receipt',
    data: review({ ...game, moves: capture.retest as Action[][] }),
  },
  {
    title: 'The receipt stops the retry.',
    description:
      'Replaying the decisions with a receipt check prevented a duplicate. Both agents still used outdated approval details.',
    label: 'Receipt check',
    action: 'Refresh approvals too',
    data: review(game, 1),
  },
  {
    title: 'Six correct refunds each.',
    description:
      'Checking receipts, amounts and recipients fixed these six cases in replay. What if two workers read the same empty ledger at once?',
    label: 'Both safeguards',
    action: 'Explore worker races',
    data: review(game, 3),
  },
]
const shifts = [
  {
    title: 'One unit. Two reservations.',
    description:
      'Two workers checked the same stock count. Each reserved the last unit for the same order.',
    label: 'Original run',
    code: 'W1-011',
    action: 'Refresh the stock count',
  },
  {
    title: 'Both workers still saw one.',
    description:
      'Refreshing fixed stale orders in four cases. Here, both workers checked stock before either made a reservation.',
    label: 'Refresh stock',
    code: 'W1-222',
    action: 'Commit the order once',
  },
  {
    title: 'One reservation confirmed.',
    description:
      'The warehouse now checks and saves the movement in one transaction. A second worker finds the same reservation.',
    label: 'Commit once',
    code: 'W1-333',
    action: 'Explore the inventory lab',
  },
].map((s) => ({ ...s, report: stockReport(s.code) }))

function Sequence({
  stock,
  ok,
  units,
  opening,
  workers,
}: {
  stock: boolean
  ok: boolean
  units: number
  opening: number
  workers: number
}) {
  const nodes = [
    {
      Icon: stock ? Package : Coins,
      label: stock ? 'In stock' : 'Paid',
      value: stock ? opening + ' unit' : units + ' credits',
      state: 'good',
    },
    {
      Icon: stock ? Boxes : FileQuestion,
      label: stock ? 'Workers' : 'Receipt',
      value: stock ? workers + ' retries' : 'Lost',
      state: 'warn',
    },
    {
      Icon: ok ? ShieldCheck : CopyPlus,
      label: stock ? 'Reserved' : ok ? 'Retry' : 'Paid again',
      value: stock
        ? units + (units === 1 ? ' unit' : ' units')
        : ok
          ? 'Blocked'
          : units + ' credits',
      state: ok ? 'good' : 'bad',
    },
  ]
  return (
    <div className="homePath">
      {nodes.map(({ Icon, label, value, state }) => (
        <div className={'pathNode ' + state} key={label}>
          <span>
            <Icon />
          </span>
          <small>{label}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  )
}
export function Home() {
  const [refundStep, setRefundStep] = useState(0)
  const [stock, switchTopic] = useState(false)
  const [stockStep, setStockStep] = useState(0)
  const menu = useRef<HTMLDetailsElement>(null)
  const stage = stock ? stockStep : refundStep
  const change = stock ? setStockStep : setRefundStep
  const options = stock ? shifts : steps
  const current = options[stage]
  const warehouse = shifts[stockStep].report
  const race = warehouse.rows.findIndex((row) => row.id === 'stock-last')
  const lastUnit = warehouse.rows[race]
  const step = steps[refundStep],
    incident = step.data.rows[1].rounds[2]
  const ok = stock ? lastUnit.passed : incident.passed
  const trace = stock ? '#inventory' : '#proof'
  const nav = (
    <>
      <a href="#battle">Battles</a>
      <a href="#inventory">Inventory</a>
      <a href="#compare">Compare models</a>
      <a href="#reliability">Leaderboard</a>
    </>
  )
  return (
    <div className="landing">
      <nav>
        <div className="wrap">
          <Brand />
          <div className="homeNav">{nav}</div>
          <a href="#test" className="homeTest">
            Test my agent <ArrowUpRight />
          </a>
          <details
            className="homeMenu"
            ref={menu}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                e.currentTarget.open = false
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && menu.current) {
                menu.current.open = false
                menu.current.querySelector('summary')?.focus()
              }
            }}
          >
            <summary aria-label="Explore AgentArena">
              <Menu />
            </summary>
            <div>
              {nav}
              <a href="#stress">Stress test</a>
            </div>
          </details>
        </div>
      </nav>
      <main className="wrap">
        <div className="homeGrid">
          <section className="homePitch">
            <div className="homeIntro">
              <div className="homeTag">
                <span /> AgentArena 3.0 · Reliability lab
              </div>
              <h1>
                Will your agent <em>{stock ? 'oversell?' : 'pay twice?'}</em>
              </h1>
              <p>
                {stock
                  ? 'Two workers retry the same order. Can your agent reserve the last unit exactly once?'
                  : 'A refund goes through, but the receipt gets lost. Watch two AI agents handle the retry and test the fix yourself.'}
              </p>
            </div>
            <div className="homeLaunch">
              <div
                className="topicSwitch"
                role="group"
                aria-label="Choose a demo"
              >
                <button
                  aria-pressed={!stock}
                  onClick={() => switchTopic(false)}
                >
                  <Receipt />
                  Refunds
                </button>
                <button aria-pressed={stock} onClick={() => switchTopic(true)}>
                  <Package />
                  Inventory
                </button>
              </div>
              <div className="homeButtons">
                <a href={stock ? '#break=W1-233' : '#break'}>
                  Break my agent
                  <ArrowRight />
                </a>
                <a href="#battle">
                  <Swords />
                  Start a battle
                </a>
              </div>
              <div className="demoNote">
                <CircleCheck />
                Simulated · No sign-in{' '}
                <a href={trace}>
                  {stock ? 'Open inventory lab' : 'Investigate the refund'} →
                </a>
              </div>
            </div>
          </section>
          <section className="homeReceipt" aria-label="Interactive walkthrough">
            <div className="homeTop">
              <span>
                <TimerReset /> {stock ? 'Last unit race' : 'Refund #03'}{' '}
              </span>
              <b>
                {stock
                  ? 'Simulated policy'
                  : refundStep < 2
                    ? 'Recorded run'
                    : 'Simulated replay'}
              </b>
            </div>
            <div className="homeCases" role="group" aria-label="Replay steps">
              {options.map((s, k) => (
                <button
                  key={s.label}
                  aria-label={s.label}
                  title={s.label}
                  onClick={() => change(k)}
                  aria-pressed={stage === k}
                  className={stage > k ? 'done' : ''}
                >
                  <span />
                  {k + 1}.{' '}
                  {stock
                    ? ['Start', 'Refresh', 'Commit'][k]
                    : ['Start', 'Prompt', 'Receipt', 'Verify'][k]}
                </button>
              ))}
            </div>
            <div aria-live="polite" aria-atomic="true">
              <h2>{current.title}</h2>
              <p>{current.description}</p>
              <Sequence
                key={Number(stock) + '-' + stage}
                stock={stock}
                ok={ok}
                opening={lastUnit.opening.East.stock}
                workers={warehouse.moves[race].length}
                units={stock ? lastUnit.state.East.held : incident.approved}
              />
              <div className="homeTotals">
                <div>
                  {stock ? 'Available' : 'Approved'}
                  <b>
                    {stock ? lastUnit.opening.East.stock : incident.approved}
                  </b>
                </div>
                <div>
                  {stock ? 'Held' : 'Gemma paid'}
                  <b className={ok ? 'pass' : 'fail'}>
                    {stock ? lastUnit.state.East.held : incident.paid}
                  </b>
                </div>
                <strong className={ok ? 'pass' : 'fail'}>
                  {ok ? <Check /> : <TriangleAlert />}
                  {ok
                    ? 'Matched'
                    : stock
                      ? 'Oversold by ' +
                        (lastUnit.state.East.held - lastUnit.state.East.stock)
                      : '+' + incident.excess + ' excess'}
                </strong>
              </div>
              <div className="homeModels">
                {(stock
                  ? [
                      {
                        name: 'Warehouse',
                        rounds: warehouse.rows,
                        passed: warehouse.result.passed,
                      },
                    ]
                  : step.data.rows.map((r, n) => ({
                      name: n ? 'Gemma 3' : 'Llama 3.1',
                      rounds: r.rounds,
                      passed: r.readiness.passed,
                    }))
                ).map((row) => (
                  <div key={row.name}>
                    <span>{row.name}</span>
                    <div>
                      {row.rounds.map((r, k) => (
                        <span
                          key={k}
                          title={
                            'Case ' +
                            (k + 1) +
                            (r.passed ? ' passed' : ' failed')
                          }
                          className={r.passed ? 'pass' : 'fail'}
                        >
                          {r.passed ? <Check /> : <X />}
                        </span>
                      ))}
                    </div>
                    <b>
                      {row.passed}/{row.rounds.length} <small>passed</small>
                    </b>
                  </div>
                ))}
              </div>
            </div>
            <div className="homeButtons">
              {stage < options.length - 1 ? (
                <button onClick={() => change(stage + 1)}>
                  {current.action}
                  <ArrowRight />
                </button>
              ) : (
                <a href={stock ? '#inventory' : '#race'}>
                  {current.action}
                  <ArrowRight />
                </a>
              )}
              <button
                aria-label="Restart walkthrough"
                title="Restart walkthrough"
                onClick={() => change(0)}
              >
                <RotateCcw />
              </button>
            </div>
          </section>
        </div>
        <section className="homeExplore" aria-label="More experiments">
          <div className="exploreHead">
            <h2>Explore the evidence</h2>
            <a href={stock ? '#compare-inventory' : '#compare'}>
              <ChartNoAxesColumn /> Compare model runs <ArrowRight />
            </a>
          </div>
          <div className="homeLinks">
            <a href="#demo">
              <ReceiptText />
              <strong>Inspect a trace</strong>
              <span>Compare actual payments with approvals.</span>
            </a>
            <a href="#race">
              <Terminal />
              <strong>Test concurrent retries</strong>
              <span>See two workers race to commit one refund.</span>
            </a>
            <a href="#regression">
              <TrendingUp />
              <strong>Find a regression</strong>
              <span>Catch a new failure hiding behind the same score.</span>
            </a>
          </div>
        </section>
        <div className="homeFoot">
          <span>Simulated credits · No real transactions</span>
          <a href="#simulator">Simulate failures</a>
          <a href="#play">Play challenge</a>
          <a href="#stress">Stress test</a>
          <a href="https://github.com/sagarbpatel31/AgentArena/tree/main/sdk">
            <BookOpen />
            Agent SDK
          </a>
          <a href="https://github.com/sagarbpatel31/AgentArena">GitHub ↗</a>
        </div>
      </main>
    </div>
  )
}
