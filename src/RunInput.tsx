import { useRef, useState } from 'react'
import { FileJson, LockKeyhole } from 'lucide-react'
import { limit, parseTrace, type Trace } from './trace.mjs'
import sample from '../examples/notifications.json'

export function RunInput({
  onRun,
  compare = false,
  onEdit,
}: {
  onRun: (trace: Trace) => void
  compare?: boolean
  onEdit?: () => void
}) {
  const [source, setSource] = useState('')
  const [error, setError] = useState('')
  const revision = useRef(0)
  const label = compare ? 'New run JSON' : 'Agent trace JSON'
  function update(s: string) {
    onEdit?.()
    revision.current++
    setSource(s)
    setError('')
  }
  function run(value: string) {
    try {
      onRun(parseTrace(value))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this trace.')
    }
  }
  return (
    <section className="run-input">
      <h2>{compare ? 'Verify a new run' : 'Test your agent'}</h2>
      <p>
        {compare
          ? 'Use a second trace with the same expectations. We check what changed on each task.'
          : 'Provide expected tasks and the actions that actually happened. Each task must write the approved quantity once to an allowed target. Each target can be used once.'}
      </p>
      <div className="run-files">
        <label>
          <FileJson />
          {compare ? 'Open new run' : 'Open JSON'}
          <input
            type="file"
            aria-label={compare ? 'Open new run' : 'Open JSON'}
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              update('')
              const token = revision.current
              if (file.size > limit) {
                setError('File exceeds 1 MiB.')
                return
              }
              try {
                const data = await file.text()
                if (token === revision.current) {
                  update(data)
                  run(data)
                }
              } catch {
                if (token === revision.current) setError('Could not read file.')
              }
            }}
          />
        </label>
        {!compare && (
          <button onClick={() => update(JSON.stringify(sample, null, 2))}>
            Fill with example
          </button>
        )}
      </div>
      <textarea
        aria-label={label}
        spellCheck={false}
        value={source}
        onChange={(e) => update(e.target.value)}
        placeholder={
          '{"version":2,"tasks":[{"id":"job-1","targets":["A"],"units":1}],"effects":[{"task":"job-1","agent":"worker","target":"A","units":1}]}'
        }
      />
      <div className="run-submit">
        <button
          className="primary"
          disabled={!source.trim()}
          onClick={() => run(source)}
        >
          {compare ? 'Compare runs' : 'Analyze trace'}
        </button>
        <span>
          <LockKeyhole /> Stays in this tab · 1 MiB limit · Use anonymous IDs
        </span>
      </div>
      {error && (
        <p className="red" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
