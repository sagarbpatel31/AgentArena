import { useState, useEffect } from 'react'
import { Check, Copy, Database, Download, History } from 'lucide-react'
import { makeFunctionReference } from 'convex/server'
import { client } from './Live'
import { online } from './MatchLive'
import { decodeSuite, controls, stress, stressScore } from './stress'
import { labels } from './lab'

type Score = ReturnType<typeof stressScore>
type Run = Score & { code: string; saved: number }
const save = makeFunctionReference<'mutation', { code: string }, Score>(
  'benchmarks:saveStress',
)
const recent = makeFunctionReference<'query', Record<string, never>, Run[]>(
  'benchmarks:recentStress',
)
function HistoryList() {
  const [rows, setRows] = useState<Run[] | null>()
  useEffect(
    () => client().onUpdate(recent, {}, setRows, () => setRows(null)),
    [],
  )
  if (!rows?.length)
    return (
      <p>
        {rows === null
          ? 'History unavailable.'
          : rows
            ? 'No saved runs yet.'
            : 'Connecting to Convex…'}
      </p>
    )
  return (
    <div className="st-history">
      {rows.map((row) => {
        const { strategy, guards } = decodeSuite(row.code)
        return (
          <a key={row.code} href={'#stress=' + row.code}>
            <b>{row.passed}/8</b>
            <span>
              {strategy.map((c) => labels[c]).join(' · ')}
              <small>
                {controls
                  .filter((c) => c.bit & guards)
                  .map((c) => c.guard)
                  .join(' + ') || 'No safeguards'}
              </small>
            </span>
            <time dateTime={new Date(row.saved).toISOString()}>
              {new Date(row.saved).toLocaleString()}
            </time>
          </a>
        )
      })}
    </div>
  )
}
export function StressHistory({
  suite,
  faults,
}: {
  suite: ReturnType<typeof stress>
  faults: number
}) {
  const { code, current } = suite
  const [status, setStatus] = useState('')
  const [copied, setCopied] = useState('')
  const [open, setOpen] = useState(false)
  const url = location.href.split('#')[0] + '#stress=' + code + '.' + faults
  useEffect(() => setCopied(''), [faults])
  useEffect(() => {
    if (status !== 'Saving…') return
    const timer = setTimeout(
      () => setStatus('Waiting for Convex. The save may still complete.'),
      12000,
    )
    return () => clearTimeout(timer)
  }, [status])
  async function publish() {
    setStatus('Saving…')
    try {
      const result = await client().mutation(save, { code })
      if (
        !Object.entries(current.score).every(
          ([k, n]) => result[k as keyof Score] === n,
        )
      )
        throw Error()
      setStatus('Verified and saved')
    } catch {
      setStatus('Could not verify. Retry when connected.')
    }
  }
  function download() {
    const href = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ ...suite, selectedFaults: faults }, null, 2)],
        { type: 'application/json' },
      ),
    )
    const link = document.createElement('a')
    link.href = href
    link.download = 'stress-' + code + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(href), 3000)
  }
  return (
    <section className="st-save">
      <div className="st-actions">
        {online && (
          <button
            className="outline"
            onClick={publish}
            disabled={status === 'Saving…' || status === 'Verified and saved'}
          >
            <Database />
            {status === 'Verified and saved' ? status : 'Save to Convex'}
          </button>
        )}
        <button
          className="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setCopied('Copied')
            } catch {
              setCopied('manual')
            }
          }}
        >
          {copied === 'Copied' ? <Check /> : <Copy />}
          {copied === 'Copied' ? 'Copied' : 'Copy test link'}
        </button>
        <button className="outline" onClick={download}>
          <Download />
          Export JSON
        </button>
      </div>
      {copied === 'manual' && (
        <input
          readOnly
          aria-label="Test link"
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
      {status && <p role="status">{status}</p>}
      <p>
        {online
          ? 'Saving publishes this setup to the shared history. Convex scores it once per unique configuration.'
          : 'Offline edition. A file link needs the same file path.'}{' '}
        Links include decisions, safeguards and the selected case. They do not
        prove model identity.
      </p>
      {online && (
        <details onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>
            <History />
            Recent public tests
          </summary>
          {open && <HistoryList />}
        </details>
      )}
    </section>
  )
}
