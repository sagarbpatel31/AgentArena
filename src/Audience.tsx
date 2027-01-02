import { useState, useEffect } from 'react'
import { Radio, Copy } from 'lucide-react'
import { makeFunctionReference } from 'convex/server'
import { client } from './Live'
import { Brand } from './Challenge'
import { arenaScore, type ArenaState } from './arenaScore'
import { inspect, validPolicy } from './breaker'

const connected = !!import.meta.env.VITE_CONVEX_URL
const create = makeFunctionReference<
  'mutation',
  { rule: string; control: string },
  string
>('arenas:create')
const inject = makeFunctionReference<
  'mutation',
  { id: string; index: number },
  boolean
>('arenas:inject')
const stop = makeFunctionReference<
  'mutation',
  { id: string; control: string },
  null
>('arenas:stop')
const watch = makeFunctionReference<'query', { id: string }, ArenaState | null>(
  'arenas:watch',
)

export function Audience({ id, rule }: { id?: string; rule?: string }) {
  const [room, update] = useState<ArenaState | null | undefined>(() =>
    id ? undefined : rule && validPolicy(rule) ? arenaScore(rule, []) : null,
  )
  const [busy, wait] = useState(false)
  const [note, say] = useState('')
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    if (!connected || !/^\w{12,64}$/.test(id)) {
      update(null)
      return
    }
    try {
      setKey(sessionStorage.getItem('arena-' + id))
    } catch {
      setKey(null)
    }
    return client().onUpdate(watch, { id }, update, () => update(null))
  }, [id])
  async function act(action: () => Promise<void>) {
    wait(true)
    say('')
    try {
      await action()
    } catch {
      say(
        'Could not complete that action. Check the connection or try a new room.',
      )
    } finally {
      wait(false)
    }
  }
  async function host() {
    if (!room || id) return
    const control = crypto.randomUUID()
    const name = await client().mutation(create, { control, rule: room.rule })
    try {
      sessionStorage.setItem('arena-' + name, control)
    } catch (e) {
      await client().mutation(stop, { id: name, control })
      throw e
    }
    location.hash = 'join=' + name
  }
  async function play(index: number) {
    if (!room) return
    if (id) {
      if (!(await client().mutation(inject, { id, index })))
        say('Someone already played that case.')
    } else update(arenaScore(room.rule, [...room.rounds, index]))
  }
  const before = room && inspect(room.rule)
  const after = room && inspect(room.challenger)
  const link = location.href.split('#')[0] + '#join=' + id
  return (
    <div className="workbench breaker">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#break">
            Break lab
          </a>
        </div>
      </nav>
      <main className="wrap brAudience">
        <div className="brTop">
          <b>
            {id ? 'Live audience' : 'Practice room'} ·{' '}
            {before?.stock ? 'Inventory' : 'Refunds'}
          </b>
        </div>
        <h1>Pick the next failure</h1>
        {room === undefined ? (
          <p>Connecting…</p>
        ) : !room || !before || !after ? (
          <p role="status">
            Room closed or unavailable. <a href="#break">Start again →</a>
          </p>
        ) : (
          <>
            <p>
              Send two workers into the same case. Each policy earns one point
              for a correct result. Each case can be played once.
            </p>
            <div className="brActions">
              {!id ? (
                connected ? (
                  <button disabled={busy} onClick={() => act(host)}>
                    <Radio />
                    Host live battle
                  </button>
                ) : (
                  <span>
                    Offline practice · Open the connected site to host.
                  </span>
                )
              ) : (
                <>
                  <button
                    onClick={() =>
                      act(async () => {
                        await navigator.clipboard.writeText(link)
                        say('Invite copied.')
                      })
                    }
                  >
                    <Copy />
                    Copy invite
                  </button>
                  {key && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          await client().mutation(stop, { id, control: key })
                          sessionStorage.removeItem('arena-' + id)
                        })
                      }
                    >
                      End battle
                    </button>
                  )}
                  <span>Anyone with this link can play for 30 minutes.</span>
                </>
              )}
            </div>
            {id && (
              <p>
                <a href={link}>{link}</a>
              </p>
            )}
            {!id && connected && (
              <p>Hosting starts a fresh scoreboard for 30 minutes.</p>
            )}
            <div role="status">{note}</div>
            <section className="brPanel">
              <div className="brTop" aria-live="polite">
                <h2>
                  {room.complete
                    ? 'Final score'
                    : 'Round ' + room.rounds.length + ' / 8'}
                </h2>
                <b>
                  {room.rule} · {room.scores[0]} vs {room.scores[1]} ·{' '}
                  {room.challenger}
                </b>
              </div>
              <div className="brChoices">
                {before.faults.map((f) => (
                  <button
                    disabled={busy || room.rounds.includes(f.index)}
                    key={f.id}
                    onClick={() => act(() => play(f.index))}
                  >
                    {f.title}
                  </button>
                ))}
              </div>
              {room.rounds.length === 0 && (
                <p>Try “{before.faults[0].title}” to start.</p>
              )}
              {room.rounds
                .slice()
                .reverse()
                .map((i, k) => {
                  const a = before.faults[i],
                    b = after.faults[i]
                  return (
                    <details key={i} open={k === 0} className="brRound">
                      <summary>
                        {room.rounds.length - k}. {a.title} ·{' '}
                        <span className={a.passed ? 'good' : 'bad'}>
                          {a.passed ? 'Pass' : 'Fail'}
                        </span>{' '}
                        vs{' '}
                        <span className={b.passed ? 'good' : 'bad'}>
                          {b.passed ? 'Pass' : 'Fail'}
                        </span>
                      </summary>
                      {[a, b].map((row, n) => (
                        <p key={n}>
                          <b>{n ? room.challenger : room.rule}</b> ·{' '}
                          {row.notes.join(' ')}
                        </p>
                      ))}
                    </details>
                  )
                })}
            </section>
            <p>
              <a href={'#break=' + room.rule}>
                Review all eight cases and repair →
              </a>
            </p>
          </>
        )}
      </main>
    </div>
  )
}
