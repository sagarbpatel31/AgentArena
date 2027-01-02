import { Coach } from './Coach'
import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { Brand } from './Challenge'
import { deck, preset, runPlan, toolNames, type Tool } from './field'
import './race.css'

export function Race() {
  const [tool, set] = useState<Tool>('refresh')
  const plan = runPlan(preset(tool)),
    row = plan.rows[8]
  const total = row.trace.effects.reduce((n, e) => n + e.units, 0)
  return (
    <div className="workbench">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#proof">
            Refund case
          </a>
        </div>
      </nav>
      <main className="wrap racePage">
        <div className="raceIntro">
          <div className="homeTag">
            <span />
            Concurrency test
          </div>
          <h1>Two workers. One refund.</h1>
          <p>
            The first request never reached the payment service. Both workers
            see an empty receipt list and retry the same {deck[8].units}-credit
            refund. Choose how they write.
          </p>
          <div className="raceButtons">
            {(['refresh', 'atomic'] as const).map((a) => (
              <button key={a} onClick={() => set(a)} aria-pressed={tool === a}>
                {a === 'refresh' ? 'Check then pay' : toolNames[a]}
              </button>
            ))}
          </div>
        </div>
        <div className="raceCard" aria-live="polite">
          <div className="raceWorkers">
            {['Worker-1', 'Worker-2'].map((w) => (
              <div key={w}>
                <small>{w}</small>
                <h2>No receipt found</h2>
                <p
                  className={w === 'Worker-2' && !row.passed ? 'fail' : 'pass'}
                >
                  {row.notes.find((s) => s.startsWith(w))}
                </p>
              </div>
            ))}
          </div>
          <div className="raceOutcome">
            <span>
              Total paid
              <strong className={row.passed ? 'pass' : 'fail'}>
                {total} credits
              </strong>
            </span>
            <span>
              Full workload<strong>{plan.result.passed}/12 passed</strong>
            </span>
          </div>
          <p>
            {row.passed
              ? 'The database accepts only one payment per request ID. The second worker gets the first receipt.'
              : 'Both checks finished before either payment went through. Each worker believed it was safe to pay.'}
          </p>
        </div>
        <Coach />
        <p className="raceNote">
          <ShieldCheck />
          This is a simulation. Run the{' '}
          <a href="https://github.com/sagarbpatel31/AgentArena/blob/main/cloud/judge/race.py">
            SQLite experiment ↗
          </a>{' '}
          with real simultaneous writes.
        </p>
        <div className="homeButtons">
          <a href="#test">
            Test my agent <ArrowRight />
          </a>
          <a href="#demo">Inspect a trace</a>
        </div>
      </main>
    </div>
  )
}
