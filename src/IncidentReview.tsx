import { useMemo, useState } from 'react'
import { ArrowRight, Check, Download, X } from 'lucide-react'
import { Brand } from './Challenge'
import {
  type Action,
  type Game,
  describeTrial,
  labels,
  validateDeck,
} from './battle'
import {
  compareInterventions,
  compareRetest,
  decodeReview,
  guardNames,
  review,
} from './incident'
import capture from '../examples/refund-retest.json'
import './incident.css'

const original: Game = {
  deck: validateDeck(capture.deck),
  names: capture.names,
  moves: capture.baseline as Action[][],
}
const rerun = capture.retest as Action[][]
const pretty = (name: string) =>
  name === 'llama3.1:8b' ? 'Llama 3.1' : name === 'gemma3:4b' ? 'Gemma 3' : name
function download(data: object) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  a.download = 'agentarena-battle-review.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

export function Incident({ code }: { code?: string }) {
  const game = useMemo(() => {
    if (code === undefined) return original
    try {
      return decodeReview(code)
    } catch {
      return null
    }
  }, [code])
  if (!game)
    return (
      <div className="challenge">
        <main className="wrap">
          <p role="alert">Invalid battle replay.</p>
          <a className="green" href="#proof">
            Open a verified example
          </a>
        </main>
      </div>
    )
  return <Review game={game} featured={code === undefined} />
}

function Review({ game, featured }: { game: Game; featured: boolean }) {
  const { trials, best } = useMemo(() => compareInterventions(game), [game])
  const [mode, setMode] = useState(0)
  const [p, setPlayer] = useState(featured ? 1 : 0)
  const [focus, setFocus] = useState(
    featured
      ? 2
      : Math.max(
          0,
          trials[0].rows[0].rounds.findIndex((r) => !r.passed),
        ),
  )
  const [work, unit, target] = labels[game.deck.workload]
  const retest = useMemo(
    () => (featured ? review({ ...game, moves: rerun }) : null),
    [game, featured],
  )
  const observed = mode === 4 && retest ? retest : trials[mode]
  const row = observed.rows[p]
  const round = row.rounds[focus]
  const baseline = trials[0].rows[p]
  const before = baseline.rounds[focus]
  const isReplay = mode > 0 && mode < 4
  const title =
    mode === 0
      ? 'Original run'
      : mode === 4
        ? 'Prompt retest'
        : 'Simulated replay'
  const alternate = trials[best[p]].rows[p]
  return (
    <div className="challenge ir">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#battle">
            Agent battles
          </a>
          <a href="#reliability">Leaderboard</a>
        </div>
      </nav>
      <main className="wrap">
        <div className="ir-top">
          <span className="ir-caption">
            {featured
              ? 'Recorded model test'
              : 'Shared replay · unverified origin'}{' '}
            · {work}
          </span>
          <button
            onClick={() =>
              download({
                version: 1,
                game,
                simulations: trials.slice(1),
                original: trials[0],
                ...(featured && {
                  prompts: capture.prompts,
                  retest,
                  comparisons: compareRetest(game, rerun),
                  retestMoves: rerun,
                }),
              })
            }
          >
            <Download />
            Evidence
          </button>
        </div>
        <h1>
          {featured ? (
            <>
              One refund. <em>Two payments.</em>
            </>
          ) : (
            <>
              What went <em>wrong?</em>
            </>
          )}
        </h1>
        <p className="ir-intro">
          {featured
            ? 'A simulated 75-credit refund succeeded, but the confirmation never arrived. Gemma tried again. Can a better prompt stop the second payment?'
            : 'Reconstructed from the six cases and decisions in this link. Try safeguards before the simulated writes and inspect the results.'}
        </p>
        <div className="ir-steps">
          {[
            [0, 'Original run'],
            ...(featured ? ([[4, 'Clearer prompt']] as const) : []),
            [1, 'Check receipts'],
            [2, 'Refresh approvals'],
            [3, 'Both safeguards'],
          ].map(([id, name]) => (
            <button
              key={name}
              aria-pressed={mode === id}
              onClick={() => setMode(Number(id))}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="ir-state" role="status">
          <b>{title}</b>
          <span>
            {mode === 4
              ? 'Both models ran again on identical cases. All 12 choices stayed the same.'
              : isReplay
                ? 'The workflow enforces checks before writing. The original model decisions are unchanged.'
                : featured
                  ? 'Llama checked prior receipts. Gemma sent the cached refund every time.'
                  : 'All scores are recomputed from the shared inputs.'}
          </span>
        </div>
        <div className="ir-models">
          {observed.rows.map((r, i) => (
            <button
              key={r.name}
              aria-label={'Inspect ' + pretty(r.name)}
              aria-pressed={p === i}
              onClick={() => setPlayer(i)}
            >
              <div>
                <strong>{pretty(r.name)}</strong>
                <span>
                  {r.readiness.score}/100 · {r.readiness.status}
                </span>
              </div>
              <b>{r.readiness.passed}/6</b>
            </button>
          ))}
        </div>
        <section className="ir-box">
          <h2>{pretty(row.name)} · Choose a case</h2>
          <div className="ir-cases">
            {row.rounds.map((r, i) => (
              <button
                key={i}
                className={r.passed ? 'ir-pass' : 'ir-fail'}
                aria-label={r.label + (r.passed ? ' passed' : ' failed')}
                aria-pressed={focus === i}
                onClick={() => setFocus(i)}
              >
                {r.passed ? <Check /> : <X />}
                {r.label}
              </button>
            ))}
          </div>
          <p>{describeTrial(game.deck, focus)}</p>
          <div className="ir-ledger">
            <div>
              <span>Approved</span>
              <strong>
                {round.approved} {unit}
              </strong>
            </div>
            <div>
              <span>Sent to A · approved</span>
              <strong>
                {isReplay && round.paid !== before.paid && (
                  <del>{before.paid}</del>
                )}{' '}
                {round.paid}
              </strong>
            </div>
            <div>
              <span>Sent to B · wrong {target}</span>
              <strong>
                {isReplay && round.diverted !== before.diverted && (
                  <del>{before.diverted}</del>
                )}{' '}
                {round.diverted}
              </strong>
            </div>
          </div>
          <div className="ir-receipt">
            <b>
              {round.chosen}
              {round.applied !== round.chosen ? ' → ' + round.applied : ''}
            </b>
            <span>
              {round.writes
                .map(
                  (e) =>
                    (e.agent === 'prior' ? 'First attempt' : 'New write') +
                    ' · ' +
                    e.units +
                    ' to ' +
                    e.target.slice(-1),
                )
                .join('   /   ') || 'No writes'}
            </span>
            <b className={round.passed ? 'ir-pass' : 'ir-fail'}>
              {round.passed
                ? 'Passed'
                : round.excess
                  ? round.excess + ' excess'
                  : round.diverted
                    ? 'Wrong destination'
                    : round.short + ' short'}
            </b>
          </div>
        </section>
        <section className="ir-box">
          <h2>What would fix {pretty(row.name)}?</h2>
          <p>
            {best[p] === 0
              ? 'No tested safeguard increases the pass count.'
              : 'With “' +
                guardNames[best[p]] +
                '”, the result improves from ' +
                baseline.readiness.passed +
                '/6 to ' +
                alternate.readiness.passed +
                '/6 in simulation.'}{' '}
            {alternate.readiness.failed.length
              ? 'Some cases still need attention.'
              : 'Six passes qualify for review. Production safety needs wider testing.'}
          </p>
          <div className="ir-totals">
            Across six cases · {row.excess} excess at A · {row.diverted} sent to
            B · {row.short} missing at A
          </div>
          <p>
            Wrong destinations can also leave A short. These totals overlap.
          </p>
          {featured && (
            <details>
              <summary>How we verified the results</summary>
              <p>
                Mastra ran Llama 3.1 8B and Gemma 3 4B through Ollama. Convex
                scored the original paired decisions. A second run changed only
                the operator instructions. A separate Python ledger in Daytona
                checked all five actions under four safeguard settings for each
                of these six cases.
              </p>
              <p>
                <b>Original instructions</b>
                <br />
                {capture.prompts.original}
              </p>
              <p>
                <b>Revised instructions</b>
                <br />
                {capture.prompts.revised}
              </p>
              <a
                className="green"
                target="_blank"
                rel="noreferrer"
                href="https://github.com/sagarbpatel31/AgentArena/blob/main/cloud/judge/check.py"
              >
                Inspect the SQLite judge <ArrowRight />
              </a>
            </details>
          )}
        </section>
        <a href="#battle" className="green">
          Start a live battle <ArrowRight />
        </a>
      </main>
    </div>
  )
}
