import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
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
      'Gemma sent the refund again when the confirmation disappeared. The first payment had already gone through.',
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
export function Home() {
  const [i, set] = useState(0)
  const step = steps[i],
    incident = step.data.rows[1].rounds[2]
  const ok = incident.passed
  return (
    <div className="landing">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#battle">
            Battles
          </a>
          <a className="hideSmall" href="#inventory">
            Inventory
          </a>
          <a className="hideSmall" href="#compare">
            Compare models
          </a>
          <a className="hideSmall" href="#reliability">
            Leaderboard
          </a>
          <a href="#test" className="homeTest">
            Test my agent <ArrowUpRight />
          </a>
        </div>
      </nav>
      <main className="wrap">
        <div className="homeGrid">
          <section>
            <div className="homeTag">
              <span />
              Agent reliability lab
            </div>
            <h1>
              Catch costly AI mistakes <em>before launch.</em>
            </h1>
            <p>
              Crash-test an agent with lost confirmations, stale data and
              simultaneous retries. See what it actually changed and test the
              fix.
            </p>
            <div className="homeButtons">
              <a href="#proof">
                Investigate the refund <ArrowRight />
              </a>
              <a href="#battle">
                <Swords />
                Start a battle
              </a>
            </div>
            <div className="homeNew">
              <a href="#inventory">
                Inventory lab <ArrowUpRight />
              </a>
              <a href="#compare">
                Model comparison <ArrowUpRight />
              </a>
            </div>
          </section>
          <section className="homeReceipt" aria-label="Interactive walkthrough">
            <div className="homeTop">
              <span>
                <ReceiptText /> Refund 03 / 06
              </span>
              <b>{i < 2 ? 'Recorded model' : 'Simulated replay'}</b>
            </div>
            <div className="homeCases">
              {steps.map((s, k) => (
                <button
                  key={k}
                  aria-label={s.label}
                  onClick={() => set(k)}
                  aria-pressed={i === k}
                >
                  <span />0{k + 1}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              <h2>{step.title}</h2>
              <p>{step.description}</p>
              <div className="homeTotals">
                <div>
                  Approved<b>{incident.approved}</b>
                </div>
                <div>
                  Gemma paid
                  <b className={ok ? 'pass' : 'fail'}>{incident.paid}</b>
                </div>
                <strong className={ok ? 'pass' : 'fail'}>
                  {ok ? <Check /> : <TriangleAlert />}
                  {ok ? 'Matched' : '+' + incident.excess + ' excess'}
                </strong>
              </div>
              <div className="homeModels">
                {step.data.rows.map((row, j) => (
                  <div key={j}>
                    <span>{j ? 'Gemma 3' : 'Llama 3.1'}</span>
                    <div>
                      {row.rounds.map((r, k) => (
                        <span
                          key={k}
                          title={r.label}
                          className={r.passed ? 'pass' : 'fail'}
                        />
                      ))}
                    </div>
                    <b>{row.readiness.passed}/6</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="homeButtons">
              {i < 3 ? (
                <button onClick={() => set(i + 1)}>
                  {step.action}
                  <ArrowRight />
                </button>
              ) : (
                <a href="#race">
                  {step.action}
                  <ArrowRight />
                </a>
              )}
              <button aria-label="Restart walkthrough" onClick={() => set(0)}>
                <RotateCcw />
              </button>
            </div>
          </section>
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
        <div className="homeFoot">
          <span>Simulated credits · No real transactions</span>
          <a href="#simulator">Simulate failures</a>
          <a href="#play">Play challenge</a>
          <a href="#stress">Stress test</a>
          <a href="https://github.com/sagarbpatel31/AgentArena">GitHub ↗</a>
        </div>
      </main>
    </div>
  )
}
