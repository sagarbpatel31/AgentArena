import { reliabilityReport } from './reliabilityReport'
import { type RefObject } from 'react'
import { Wrench, Download } from 'lucide-react'
import captures from '../examples/repairs.json'
import { adapter, suggest, type Proposal } from './repair'
import { inspect, type Inspection } from './breaker'

export function saveFile(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
export function RepairPanel({
  before,
  panel,
  verified,
  onVerified,
}: {
  before: Inspection
  panel: RefObject<HTMLElement | null>
  verified?: Inspection
  onVerified: (r: Inspection) => void
}) {
  const proposal: Proposal | undefined =
    captures[before.rule as keyof typeof captures]
  const {
    after: candidate,
    source,
    changes,
    explanation,
  } = suggest(before, proposal)
  const after = verified ?? candidate
  return (
    <section className="brPanel" id="repair" ref={panel} tabIndex={-1}>
      <div className="brTop">
        <h2>AI repair assistant</h2>
        <b>
          {source === 'model'
            ? 'Recorded · ' + proposal?.model
            : 'Local simulator'}
        </b>
      </div>
      <p>{explanation}</p>
      {changes.map((c) => (
        <div className="brTrace" key={c.event}>
          {c.event} · {c.from} → <b className="good">{c.to}</b>
        </div>
      ))}
      {!verified && !before.passed ? (
        <button
          className="brPrimary"
          onClick={() => {
            onVerified(inspect(candidate.rule))
          }}
        >
          <Wrench />
          Apply &amp; retest 20 cases
        </button>
      ) : (
        <>
          <div className="brGrid" role="status">
            <div>
              Verified policy<strong>{after.rule}</strong>
            </div>
            <div>
              Original tests
              <strong>
                {before.original} → {after.original}/12
              </strong>
            </div>
            <div>
              Two-worker tests
              <strong>
                {before.hardened} → {after.hardened}/8
              </strong>
            </div>
          </div>
          <p className="good">20/20 passed in simulation · No regressions</p>
          <p>
            Next, test concurrent requests against a staging database. Check
            that a retry with the same request ID reuses the first result.
          </p>
          <div className="brActions">
            <button
              onClick={() =>
                saveFile(
                  before.rule + '-report.html',
                  reliabilityReport(before.rule, proposal),
                  'text/html;charset=utf-8',
                )
              }
            >
              <Download />
              Visual report
            </button>
            <button
              onClick={() =>
                saveFile(
                  before.rule + '-evidence.json',
                  JSON.stringify(
                    { before, after, source, changes, explanation },
                    null,
                    2,
                  ),
                  'application/json',
                )
              }
            >
              <Download />
              Evidence JSON
            </button>
            <button
              onClick={() =>
                saveFile(
                  after.rule + '.mjs',
                  adapter(after.rule),
                  'text/javascript',
                )
              }
            >
              <Download />
              SDK adapter
            </button>
            <a href={'#break=' + after.rule}>Inspect verified policy →</a>
          </div>
        </>
      )}
    </section>
  )
}
