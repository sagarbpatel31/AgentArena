import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  ShieldCheck,
  Play,
  Download,
  RotateCcw,
  Radio,
} from 'lucide-react'
import capture from '../examples/llama-refunds.json'
import { labels, model, nextTurn, replay, type Choice } from './lab'
import './lab.css'

const recorded = capture.choices as Choice[]
const connected = !!document.querySelector(
  'meta[name="agent-lab"][content="local"]',
)

function exportRun(log: Choice[], guarded: boolean, source: string) {
  const { trace } = replay(log, guarded)
  if (source === 'Edited') for (const e of trace.effects) e.agent = 'what-if'
  const data = { ...trace, choices: log, source, guarded }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  link.download = guarded ? 'refund-guarded.json' : 'refund-raw.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}

async function streamRun(
  signal: AbortSignal,
  update: (choices: Choice[]) => void,
) {
  const response = await fetch('/api/refunds', {
    method: 'POST',
    headers: { 'X-Agent-Lab': 'run' },
    signal,
  })
  if (response.status === 409)
    throw Error('Another run is active. Try again when it finishes.')
  const failure =
    'Run incomplete. Check that Ollama has llama3.1:8b and try again.'
  if (!response.ok || !response.body) throw Error(failure)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  const log: Choice[] = []
  let pending = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) throw Error(failure)
    const lines = (pending + value).split('\n')
    pending = lines.pop()!
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.done && !nextTurn(log)) return
      if (!event.choice) throw Error(failure)
      log.push(event.choice)
      replay(log, false)
      update([...log])
    }
  }
}

export function AgentLab() {
  const [log, setLog] = useState(recorded)
  const [source, setSource] = useState('Recorded')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const raw = replay(log, false)
  const safe = replay(log, true)
  const next = nextTurn(log)
  const complete = !next && !running && !error
  function restore() {
    setSource('Recorded')
    setLog(recorded)
    setError('')
  }
  async function start() {
    const controller = new AbortController()
    request.current = controller
    setError('')
    setLog([])
    setSource('Local')
    setRunning(true)
    try {
      await streamRun(controller.signal, setLog)
    } catch (err) {
      setError(
        controller.signal.aborted
          ? 'Run cancelled.'
          : err instanceof Error
            ? err.message
            : 'Run failed.',
      )
    } finally {
      controller.abort()
      setRunning(false)
    }
  }
  function edit(index: number, choice: Choice) {
    const copy = [...log]
    copy[index] = choice
    if (index === 0 && choice === 'skip') copy.splice(1, 1)
    // Reinstating a skipped first write introduces a timeout. Default to checking its receipt.
    if (index === 0 && log[0] === 'skip') copy.splice(1, 0, 'check')
    setLog(copy)
    setSource('Edited')
  }
  return (
    <div className="lab">
      <div className="lab-head">
        <div>
          <strong>{model}</strong>
          <small>Mastra · Ollama</small>
        </div>
        {connected &&
          (running ? (
            <button
              className="outline"
              onClick={() => request.current?.abort()}
            >
              Cancel run
            </button>
          ) : (
            <button className="primary" onClick={start}>
              <Play />
              Run local model
            </button>
          ))}
        <span className="lab-tag">
          {running
            ? 'Running locally'
            : source === 'Recorded'
              ? 'Recorded run'
              : source === 'Edited'
                ? 'What if'
                : error
                  ? 'Interrupted'
                  : 'Local run'}
        </span>
      </div>
      <p>
        Three refunds. One lost reply. One stale quote. Compare the same
        decisions with and without duplicate protection and approval checks.
      </p>
      <div className="lab-totals" aria-live="polite">
        {[raw, safe].map((run, i) => (
          <section key={i}>
            <h3>
              {i ? <ShieldCheck /> : <Bot />}
              {i ? 'Guarded replay' : 'Raw writes'}
            </h3>
            <strong className={!complete ? '' : run.passed ? 'green' : 'red'}>
              {run.totalCredits} <span>credits</span>
            </strong>
            <small>
              {complete
                ? run.valid + '/3 correct · ' + run.excess + ' excess'
                : run.trace.effects.length +
                  (run.trace.effects.length === 1
                    ? ' write so far'
                    : ' writes so far')}
            </small>
          </section>
        ))}
      </div>
      <div className="lab-lines">
        <div className="lab-line lab-columns">
          <span>Tool decision</span>
          <span>Raw</span>
          <span>Guarded</span>
        </div>
        {raw.steps.map((step, i) => {
          const other = safe.steps[i]
          const changed = step.added !== other.added
          return (
            <div key={i} className={'lab-line' + (changed ? ' lab-diff' : '')}>
              <div>
                <small>
                  {step.order} ·{' '}
                  {step.retry ? 'Timeout' : 'Quote ' + step.quote}
                </small>
                <select
                  aria-label={
                    step.order + (step.retry ? ' timeout' : ' refund')
                  }
                  disabled={!complete}
                  value={step.choice}
                  onChange={(e) => edit(i, e.target.value as Choice)}
                >
                  {step.options.map((key) => (
                    <option key={key} value={key}>
                      {labels[key]}
                    </option>
                  ))}
                </select>
              </div>
              {[step, other].map((s, j) => (
                <div key={j}>
                  <strong className={changed ? (j ? 'green' : 'red') : ''}>
                    {s.added ? '+' + s.added : '0'}
                  </strong>
                  <small>{s.observation}</small>
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {running && (
        <p role="status">
          {next
            ? 'Waiting for ' + model + ' · ' + next.order + '…'
            : 'Finishing audit…'}
        </p>
      )}
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      {complete && (
        <>
          <p>
            <b>{raw.excess - safe.excess} excess credits prevented.</b>{' '}
            {safe.missing
              ? safe.missing === 1
                ? 'One skipped refund still needs attention. '
                : safe.missing + ' skipped refunds still need attention. '
              : ''}
            Change a decision above to try a different outcome. Edits run
            locally without calling the model.
          </p>
          <div className="lab-actions">
            <button
              className="outline"
              onClick={() => exportRun(log, false, source)}
            >
              <Download />
              Raw trace
            </button>
            <button
              className="outline"
              onClick={() => exportRun(log, true, source)}
            >
              <Download />
              Guarded trace
            </button>
          </div>
        </>
      )}
      {(!connected || (!running && source !== 'Recorded')) && (
        <div className="lab-actions lab-bottom">
          {!connected && (
            <small>
              <Radio /> For live inference, start Ollama and run{' '}
              <code>npm run lab</code> from the repo.
            </small>
          )}
          {!running && source !== 'Recorded' && (
            <button className="outline" onClick={restore}>
              <RotateCcw />
              Restore recording
            </button>
          )}
        </div>
      )}
    </div>
  )
}
