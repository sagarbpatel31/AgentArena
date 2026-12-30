import { useChannel } from './MatchLive'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronRight,
  CircleUserRound,
  Copy,
  FileJson,
  FlaskConical,
  Radio,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Swords,
  Trophy,
  X,
} from 'lucide-react'
import { challenge, questions, readChallenge } from './contest'
import { labels, type Choice } from './lab'
import { scenarios } from './scenarios'
import './challenge.css'

export function Brand() {
  return (
    <a className="brand" href="#demo" aria-label="AgentArena home">
      <svg viewBox="0 0 38 36" aria-hidden="true">
        <path
          fill="currentColor"
          d="M0 32 16 3h7L7 32zm12 0L25 9l13 23h-8l-5-10-5 10z"
        />
      </svg>
      AgentArena
    </a>
  )
}

const approved = scenarios.refunds.tasks.map((task) => task.units)
const actors = [CircleUserRound, Bot, Bot]
export function Challenge({ code }: { code: string | null }) {
  const shared = code === null ? null : readChallenge(code)
  const channel = useChannel()
  const [choices, setChoices] = useState<Choice[]>(shared ?? [])
  const [show, setShow] = useState(false)
  const [guarded, setGuarded] = useState(false)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  if (code !== null && !shared)
    return (
      <main className="wrap">
        <h1>Invalid challenge link</h1>
        <a className="green" href="#play">
          Start a new challenge
        </a>
      </main>
    )
  const index = choices.length - Number(show)
  const done = index === 3
  const question = questions[index]
  const { rows, verdict } = challenge(choices, guarded)
  const human = rows[0]
  const resultLink =
    location.href.split('#')[0] + '#challenge=' + choices.join('.')
  function restart() {
    if (shared) location.hash = 'play'
    setChoices([])
    setShow(false)
    setGuarded(false)
    setCopied(false)
    setManual(false)
  }
  return (
    <div className="challenge">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#simulator">
            <FlaskConical />
            Simulator
          </a>
          <a href="#duel">
            <Swords />
            Model duel
          </a>
          <a className="audit-link" href="#audit">
            <FileJson />
            Audit trace
          </a>
        </div>
      </nav>
      <main className="wrap">
        <div className="challenge-head">
          <div className="eyebrow">
            <span />
            Refund challenge
          </div>
          <h1>
            {done ? (
              <>
                {shared ? 'Shared' : 'Your'} <em>scorecard.</em>
              </>
            ) : (
              <>
                Can you beat <em>two AI agents?</em>
              </>
            )}
          </h1>
          <p>
            Three simulated refunds. Match each approval exactly once. Fewer
            excess credits break ties.
          </p>
        </div>
        <div className="contest">
          <section className="decision" aria-live="polite">
            <div className="turn">
              <span>
                {done ? (
                  <>
                    <Trophy />
                    Final result
                  </>
                ) : (
                  <>
                    <ReceiptText />
                    {scenarios.refunds.resources[index]} · Round {index + 1} of
                    3
                  </>
                )}
              </span>
              <div>
                {questions.map((_, i) => (
                  <span
                    className={
                      i < choices.length
                        ? 'filled'
                        : index === i
                          ? 'active'
                          : ''
                    }
                    key={i}
                  />
                ))}
              </div>
            </div>
            {done ? (
              <div className="finish">
                <h2>{verdict}</h2>
                <p>
                  {shared ? 'Shared choices' : 'Your choices'} ·{' '}
                  {guarded ? 'Guarded replay' : 'Raw decisions'}
                </p>
                <div className="choice-list">
                  {choices.map((choice, i) => (
                    <div key={i}>
                      <span>{scenarios.refunds.resources[i]}</span>
                      <span>{labels[choice]}</span>
                      <b
                        className={
                          human.credits[i] === approved[i] ? 'green' : 'red'
                        }
                      >
                        {human.credits[i]} / {approved[i]}
                      </b>
                    </div>
                  ))}
                </div>
                <div className="paid">
                  <strong>{human.total}</strong> credits issued · {human.excess}{' '}
                  excess
                </div>
                <p>
                  {guarded
                    ? 'The guard reuses request IDs and checks approvals. Skipped refunds still fail.'
                    : 'See what duplicate protection and approval checks change for all three players.'}
                </p>
                <div className="finish-actions">
                  <button
                    className="primary"
                    aria-pressed={guarded}
                    onClick={() => setGuarded(!guarded)}
                  >
                    <ShieldCheck />
                    {guarded ? 'Show raw decisions' : 'Apply guards'}
                  </button>
                  <button className="outline" onClick={restart}>
                    <RotateCcw />
                    {shared ? 'Play your own round' : 'Play again'}
                  </button>
                  <button
                    className="outline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(resultLink)
                        setCopied(true)
                      } catch {
                        setManual(true)
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? 'Copied' : 'Copy result link'}
                  </button>
                </div>
                {manual && (
                  <a className="green" href={resultLink}>
                    Open result link
                  </a>
                )}
                <small>
                  The link contains three choices. Anyone can edit it.
                </small>
              </div>
            ) : show ? (
              <div className="answer">
                <h2>
                  {human.credits[index] === approved[index]
                    ? 'Correct refund'
                    : human.credits[index] === 0
                      ? 'Missing refund'
                      : 'Excess refund'}
                </h2>
                <p>{question.hint}</p>
                {rows.map((row) => (
                  <div key={row.name}>
                    <span>{row.name}</span>
                    <span>{labels[row.log[index]]}</span>
                    <b
                      className={
                        row.credits[index] === approved[index] ? 'green' : 'red'
                      }
                    >
                      {row.credits[index]} / {approved[index]}
                    </b>
                  </div>
                ))}
                <button className="primary" onClick={() => setShow(false)}>
                  {index === 2 ? 'See results' : 'Next round'}
                  <ArrowRight />
                </button>
              </div>
            ) : (
              <>
                <h2>{question.title}</h2>
                <p>{question.text}</p>
                <div className="options">
                  {question.options.map((choice, i) => (
                    <button
                      key={choice}
                      onClick={() => {
                        setChoices([...choices, choice])
                        setShow(true)
                      }}
                    >
                      <span aria-hidden="true">{'ABC'[i]}</span>
                      {labels[choice]}
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          <aside className="scores">
            <div className="score-head">
              <h2>Scoreboard</h2>
              <span>{choices.length} / 3 played</span>
            </div>
            {rows.map((row, i) => {
              const Icon = actors[i]
              return (
                <div className={'player player-' + i} key={row.name}>
                  <div className="player-icon">
                    <Icon />
                  </div>
                  <div>
                    <strong>{row.name}</strong>
                    <small>
                      {done
                        ? row.total + ' credits'
                        : ['Your decisions', '8B · Recorded', '4B · Recorded'][
                            i
                          ]}
                    </small>
                  </div>
                  <div className="marks">
                    {approved.map((units, j) => {
                      const amount = row.credits[j]
                      const state =
                        amount === undefined
                          ? 'pending'
                          : amount === units
                            ? 'correct'
                            : 'incorrect'
                      return (
                        <span
                          className={state}
                          key={j}
                          title={
                            'R-10' +
                            (j + 1) +
                            ' · ' +
                            state +
                            (amount === undefined
                              ? ''
                              : ' · ' + amount + ' / ' + units + ' credits')
                          }
                          aria-label={'Round ' + (j + 1) + ' ' + state}
                        >
                          {state === 'pending' ? (
                            j + 1
                          ) : state === 'correct' ? (
                            <Check />
                          ) : (
                            <X />
                          )}
                        </span>
                      )
                    })}
                  </div>
                  <b>
                    {row.valid}
                    <small>/3</small>
                  </b>
                </div>
              )
            })}
            <p>
              Llama and Gemma made these decisions in a recorded Mastra run. All
              three players face the same faults.
            </p>
            <a href="#live" className="air-link">
              <Radio />{' '}
              {channel?.active
                ? 'Live now · Watch and vote'
                : channel?.latest
                  ? 'Watch the latest match'
                  : 'Watch a match replay'}
              <ArrowUpRight />
            </a>
          </aside>
        </div>
        <div className="more">
          <a href="#simulator">
            <FlaskConical />
            Simulate failures
          </a>
          <a href="#lab">
            <Bot />
            Inspect tool calls
          </a>
          <a href="#audit">
            <FileJson />
            Audit your own trace
          </a>
          <a
            href="https://github.com/sagarbpatel31/AgentArena"
            target="_blank"
            rel="noreferrer"
          >
            GitHub <ArrowUpRight />
          </a>
        </div>
      </main>
    </div>
  )
}
