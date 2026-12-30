import { useEffect, useState } from 'react'
import {
  Radio,
  History,
  Play,
  Pause,
  ArrowRight,
  ChevronRight,
  Repeat2,
} from 'lucide-react'
import { Brand } from './Challenge'
import { Board } from './MatchBoard'
import {
  online,
  QuotePoll,
  ReplayLink,
  useChannel,
  useMatch,
  type Archive,
} from './MatchLive'
import { readReplay, replayCode, score, type Move } from './duel'
import recording from '../examples/duel.json'
import './broadcast.css'

const sample = recording.filter((m) => m.round !== 'fresh') as Move[]

function OnAir({ id }: { id: string }) {
  const match = useMatch(id)
  if (!match)
    return (
      <p role="status">
        {match === null ? 'Refreshing the match…' : 'Connecting to the match…'}
      </p>
    )
  const { poll, moves, pollEndsAt } = match
  return (
    <>
      <p role="status" className="air-caption">
        {moves.length === 0
          ? 'Both models are deciding how to retry. Voting opens after round 1.'
          : poll.locked === null
            ? 'Choose which quote both agents see next. The approved refund is 40 credits.'
            : moves.length === 1
              ? 'The vote is locked. Both models are deciding what to refund.'
              : 'Waiting for the final refund…'}
      </p>
      {moves.length > 0 && (
        <QuotePoll id={id} poll={poll} endsAt={pollEndsAt} />
      )}
      <Board {...match} source="Live decisions" />
    </>
  )
}

function Playback({ archive }: { archive?: Archive | null }) {
  const original = archive && readReplay(archive.code)
  const actual = original || sample
  const stale = actual[1].round === 'stale'
  const [flip, setFlip] = useState(false)
  const [step, setStep] = useState(3)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    if (step === 3) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setStep(step + 1), 2400)
    return () => clearTimeout(timer)
  }, [playing, step])
  function jump(n: number) {
    setPlaying(false)
    setStep(n)
  }
  const scenario: Move[] = actual.map((m, i) =>
    flip && i === 1 ? { ...m, round: stale ? 'fresh' : 'stale' } : m,
  )
  const moves = scenario.slice(0, step)
  const total = archive ? archive.stale + archive.fresh : 0
  return (
    <>
      <p className="air-caption">
        {original && archive ? (
          <>
            <time dateTime={new Date(archive.finished).toISOString()}>
              {new Date(archive.finished).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
            {' · '}
            {total
              ? archive.stale + ' stale / ' + archive.fresh + ' current'
              : 'No votes'}{' '}
            · {stale ? 'Stale' : 'Current'} quote{' '}
            {archive.stale === archive.fresh ? 'by default' : 'won'}
          </>
        ) : (
          'Sample match · Recorded model decisions with a stale quote'
        )}
      </p>
      <div className="air-controls">
        <button
          className="primary"
          onClick={() => {
            if (step === 3) setStep(1)
            setPlaying(!playing)
          }}
        >
          {playing ? <Pause /> : <Play />}
          {playing ? 'Pause' : step === 3 ? 'Play match' : 'Resume'}
        </button>
        <div role="group" aria-label="Jump to round">
          {[1, 2, 3].map((n) => (
            <button
              className="outline"
              key={n}
              onClick={() => jump(n)}
              aria-label={'Round ' + n}
              aria-pressed={step === n}
            >
              {n}
            </button>
          ))}
        </div>
        <button
          className="outline"
          aria-pressed={flip}
          onClick={() => {
            setFlip(!flip)
            jump(3)
          }}
        >
          <Repeat2 />
          {flip
            ? 'Restore original'
            : stale
              ? 'Try current quote'
              : 'Try stale quote'}
        </button>
      </div>
      {flip && (
        <p className="air-note" role="status">
          What if both models saw {stale ? '40' : '80'} credits? This simulation
          keeps all six decisions fixed. No models were rerun.
        </p>
      )}
      <Board
        moves={moves}
        raw={score(moves)}
        guarded={score(moves, true)}
        recorded={true}
        source={flip ? 'What-if simulation' : 'Recorded decisions'}
      />
      <ReplayLink
        code={replayCode(scenario)}
        label={flip ? 'Open what-if replay' : 'Open shareable replay'}
      />
    </>
  )
}

export function BroadcastPage() {
  const channel = useChannel()
  const live = channel?.active
  const archive = channel?.latest
  return (
    <div className="challenge air">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#play">
            Play challenge <ArrowRight />
          </a>
        </div>
      </nav>
      <main className="wrap duel">
        <div>
          <div className="eyebrow">
            {live ? (
              <>
                <Radio /> On air
              </>
            ) : channel === undefined ? (
              'Checking for a match…'
            ) : (
              <>
                <History />
                {archive ? 'Latest broadcast' : 'Match replay'}
              </>
            )}
          </div>
          <h1>
            Llama <em>vs</em> Gemma
          </h1>
        </div>
        {channel !== undefined && (
          <section className="air-stage">
            {online && channel === null && (
              <p role="status">
                Live connection unavailable. Showing a sample while we
                reconnect.
              </p>
            )}
            {live ? (
              <OnAir id={live} key={live} />
            ) : (
              <Playback key={archive?.finished ?? 'sample'} archive={archive} />
            )}
          </section>
        )}
        <footer>
          <p>
            {online
              ? 'This page switches to the next live match automatically. The host runs both models locally and sends their decisions to Convex.'
              : 'Offline edition · Replay the decisions or play the challenge.'}
          </p>
          <a href="#duel">
            Host a duel <ChevronRight />
          </a>
        </footer>
      </main>
    </div>
  )
}
