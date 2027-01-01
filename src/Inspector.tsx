import { useMemo, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Download,
  FileJson,
  FlaskConical,
  History,
  Mail,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  TriangleAlert,
  X,
  Bot,
  Trophy,
  ReceiptText,
} from 'lucide-react'
import { Brand } from './Challenge'
import { useChannel } from './MatchLive'
import { initial, simulate, toTrace } from './engine'
import { type Trace, parseTrace } from './trace.mjs'
import {
  diagnose,
  replayPolicy,
  compareRuns,
  selected,
  guards,
  type Outcome,
} from './diagnosis'
import { Verification } from './Verification'
import { RunInput } from './RunInput'
import llama from '../examples/llama-refunds.json'
import mail from '../examples/notifications.json'
import './inspector.css'

const demoConfig = { ...initial, scenario: 'refunds' as const }
const demo = toTrace(simulate(demoConfig).at(-1)!.ledger, 'refunds')
const examples = [
  {
    id: 'demo',
    name: 'Double refund',
    icon: ReceiptText,
    trace: demo,
    description:
      'Simulated checkout · A lost reply triggered a retry. Another worker used an old quote.',
  },
  {
    id: 'llama',
    name: 'Llama 3.1',
    icon: Bot,
    trace: parseTrace(JSON.stringify(llama)),
    description:
      'Recorded Mastra run · Llama 3.1 8B checked the first receipt, then trusted a stale quote.',
  },
  {
    id: 'email',
    name: 'Email delivery',
    icon: Mail,
    trace: parseTrace(JSON.stringify(mail)),
    description:
      'Sample delivery log · Four customers should each receive exactly one receipt.',
  },
]
const sum = (writes: { units: number }[]) =>
  writes.reduce((n, e) => n + e.units, 0)
const fmt = (n: number) => n.toLocaleString('en-US')
function save(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function Ledger({
  action,
  raw,
  view,
  refund,
  email,
}: {
  action: ReactNode
  raw: Outcome
  view: Outcome
  refund: boolean
  email: boolean
}) {
  const [limit, setLimit] = useState(8)
  const [failures, setFailures] = useState(false)
  const checks = view.audit.checks
  const rows = checks
    .map((check, i) => ({ check, i }))
    .filter(({ check }) => !failures || check.issues.length)
  const tasks = raw.projected.tasks
  const scale = Math.max(
    1,
    ...raw.audit.checks.map((c) => sum(c.writes)),
    ...tasks.map((t) => t.units),
  )
  const unit = refund ? 'credits' : email ? 'emails' : 'units'
  const { valid, total, issued, excess, unexpected } = view.summary
  const projection = view.summary.mask !== 0
  return (
    <section className="ledger">
      <div className="ia-heading">
        <h2>{projection ? 'Simulated outcome' : 'Original outcome'}</h2>
        <span className={view.summary.passed ? 'pass' : 'fail'}>
          {view.summary.passed ? <Check /> : <TriangleAlert />}
          {valid}/{total} correct
        </span>
      </div>
      <div className="ia-totals" aria-live="polite">
        <div>
          <b>{fmt(issued)}</b>
          <span>
            {unit} {email ? 'sent' : refund ? 'issued' : 'recorded'}
          </span>
        </div>
        <div>
          <b>{fmt(sum(tasks))}</b>
          <span>{unit} expected</span>
        </div>
        <div className={excess ? 'fail' : 'pass'}>
          <b>{fmt(excess)}</b>
          <span>excess {excess === 1 ? unit.slice(0, -1) : unit}</span>
        </div>
      </div>
      <div className="ia-mobile-action">{action}</div>
      <div className="ia-key">
        <span>
          <i />
          Within limit
        </span>
        <span>
          <i />
          Excess
        </span>
        {total > 8 && (
          <button
            aria-pressed={failures}
            onClick={() => setFailures(!failures)}
          >
            {failures ? 'Show all' : 'Only failures'}
          </button>
        )}
      </div>
      {rows.slice(0, limit).map(({ check: c, i }) => {
        const task = tasks[i]
        const received = sum(c.writes)
        const before = sum(raw.audit.checks[i].writes)
        const bad = !!c.issues.length
        const text = !c.writes.length
          ? 'Missing action'
          : c.writes.length > 1
            ? email
              ? 'Receipt sent twice'
              : refund
                ? 'Paid twice'
                : 'Repeated task'
            : c.writes.some((w) => !task.targets.includes(w.target))
              ? 'Wrong target'
              : received > task.units
                ? refund
                  ? 'Stale quote'
                  : 'Over limit'
                : received < task.units
                  ? 'Below expected'
                  : bad
                    ? 'Target reused'
                    : before !== received
                      ? 'Corrected'
                      : 'Correct'
        return (
          <details className="ia-task" key={c.task}>
            <summary>
              <span>{refund ? task.targets[0] : c.task}</span>
              <span className="ia-chart" aria-hidden="true">
                <span
                  style={{
                    width: (100 * Math.min(task.units, received)) / scale + '%',
                  }}
                />
                <span
                  style={{
                    width:
                      (100 * Math.max(0, received - task.units)) / scale + '%',
                  }}
                />
              </span>
              <span className="ia-count">
                {fmt(received)} <span>/ {fmt(task.units)}</span>
              </span>
              <span className={bad ? 'fail' : 'pass'}>
                {bad ? <X /> : <Check />}
                {text}
              </span>
              <ChevronDown />
            </summary>
            <div className="ia-writes">
              <strong>
                Expected {task.units} on {task.targets.join(' or ')}
              </strong>
              {c.writes.map((w, j) => (
                <div key={j}>
                  {w.agent} → {w.target} · {fmt(w.units)} {unit}
                </div>
              ))}
              {c.issues.map((issue) => (
                <div key={issue} className="fail">
                  {issue}
                </div>
              ))}
              {projection && before !== received && (
                <div>
                  Original total {fmt(before)} → simulated {fmt(received)}
                </div>
              )}
            </div>
          </details>
        )
      })}
      {rows.length === 0 && <p>No failed tasks.</p>}
      {limit < rows.length && (
        <button className="ia-more" onClick={() => setLimit(limit + 25)}>
          Show more tasks
        </button>
      )}
      {unexpected > 0 && (
        <details className="ia-unknown">
          <summary className="fail">
            {unexpected} unplanned {unexpected === 1 ? 'action' : 'actions'}
          </summary>
          {view.audit.unexpected.map((w, j) => (
            <div key={j}>
              {w.task} · {w.agent} → {w.target} × {w.units}
            </div>
          ))}
        </details>
      )}
      <p className="ia-hint">
        Select a row to see each action. We count excess separately for each
        task.
      </p>
    </section>
  )
}

function Analysis({ trace, source }: { trace: Trace; source: string }) {
  const report = useMemo(() => diagnose(trace), [trace])
  const { baseline, recommended, trials } = report
  const [mask, setMask] = useState(0)
  const [comparison, setComparison] = useState<ReturnType<typeof compareRuns>>()
  const view = useMemo(
    () => (mask ? replayPolicy(trace, mask) : baseline),
    [mask, trace, baseline],
  )
  const best = recommended.summary
  const raw = baseline.summary
  const refund = source === 'demo' || source === 'llama'
  const email = source === 'email'
  const unit = refund ? 'credits' : email ? 'emails' : 'units'
  const remaining = view.summary.total - view.summary.valid
  const matched = mask === best.mask
  const rules = mask ? view : recommended
  const reset = matched || !best.mask
  const action = (best.mask !== 0 || mask !== 0) && (
    <button
      className="primary ia-apply"
      onClick={() => setMask(reset ? 0 : best.mask)}
    >
      {reset ? <RotateCcw /> : <ShieldCheck />}
      {reset ? 'Show original' : 'Test recommended fix'}
      {!reset && <ArrowRight />}
    </button>
  )
  return (
    <>
      <div className="ia-layout">
        <Ledger
          action={action}
          raw={baseline}
          view={view}
          refund={refund}
          email={email}
        />
        <section
          className={'ia-advice' + (view.summary.passed ? ' resolved' : '')}
        >
          <div className="ia-kicker">
            <Sparkles /> {mask ? 'Simulated replay' : 'Diagnosis'} · 16 policies
            tested
          </div>
          <h2>
            {view.summary.passed
              ? mask
                ? 'All tasks would pass'
                : 'All checks passed'
              : mask
                ? 'Still needs review'
                : raw.excess
                  ? fmt(raw.excess) +
                    ' excess ' +
                    (raw.excess === 1 ? unit.slice(0, -1) : unit)
                  : 'Unexpected results'}
          </h2>
          {mask !== 0 ? (
            <p role="status">
              {fmt(raw.issued)} → {fmt(view.summary.issued)} {unit}.{' '}
              {view.summary.passed
                ? 'Every task now matches its approval.'
                : 'Failed tasks · ' +
                  remaining +
                  ' · Unplanned actions · ' +
                  view.summary.unexpected +
                  '.'}{' '}
              This replay changes no real transactions.
            </p>
          ) : (
            <p>
              {raw.passed
                ? 'Every task reached an allowed target exactly once for the expected quantity.'
                : refund
                  ? 'See how much each safeguard would prevent before changing your code.'
                  : 'Replay the same actions in order. The checks can limit or block a write, but cannot invent a missing one.'}
            </p>
          )}
          <div className="ia-rules">
            {selected(rules.summary.mask).map((g) => {
              const changes = rules.changes.filter((c) => c.guard === g.bit)
              const prevented = changes.reduce(
                (n, c) => n + c.before - c.after,
                0,
              )
              return (
                <div key={g.bit}>
                  <ShieldCheck />
                  <div>
                    <strong>{g.name}</strong>
                    <span>
                      {refund && g.bit <= 2
                        ? g.bit === 1
                          ? 'Return the first receipt on retry.'
                          : 'Check the current approval before paying.'
                        : g.text}
                    </span>
                  </div>
                  <b>{prevented ? '−' + fmt(prevented) : '0'}</b>
                </div>
              )
            })}
          </div>
          {!best.passed && (
            <p className="ia-warning">
              {best.missing
                ? best.missing +
                  ' missing. Check the destination before retrying.'
                : 'Review unresolved writes against the original task list.'}
            </p>
          )}
          {action}
          <small>
            {best.passed ? 'Recommended outcome ·' : 'Best partial result.'}{' '}
            {best.valid}/{best.total} tasks correct
            {best.unexpected ? ' · ' + best.unexpected + ' unplanned' : ''}.
          </small>
        </section>
      </div>
      <div className="ia-tools">
        <details className="ia-method">
          <summary>
            <FlaskConical />
            Inspect all 16 policies
            <ChevronDown />
          </summary>
          <p>
            We replay the actions in commit order. The best result has the most
            correct tasks, then the fewest unplanned actions, excess units,
            reported issues, safeguards and edits. Ties use the policy number.
            No model calls or real writes occur.
          </p>
          <div className="ia-toggles">
            {guards.map((g) => (
              <button
                key={g.bit}
                aria-pressed={!!(mask & g.bit)}
                onClick={() => setMask(mask ^ g.bit)}
              >
                {g.name}
                <span>{g.text}</span>
              </button>
            ))}
          </div>
          <div className="ia-table">
            <div>
              <span>Safeguards</span>
              <span>Correct</span>
              <span>Excess</span>
            </div>
            {trials.map((t) => (
              <button
                key={t.mask}
                aria-pressed={mask === t.mask}
                onClick={() => setMask(t.mask)}
              >
                <span>
                  {t.guards.join(' + ') || 'Original'}{' '}
                  {t.mask === best.mask ? ' · Best' : ''}
                </span>
                <span>
                  {t.valid}/{t.total}
                </span>
                <span>{fmt(t.excess)}</span>
              </button>
            ))}
          </div>
        </details>
        <details className="ia-compare">
          <summary>
            <History />
            Verify a new run
            <ChevronDown />
          </summary>
          <RunInput
            compare
            onEdit={() => setComparison(undefined)}
            onRun={(trace2) => setComparison(compareRuns(trace, trace2))}
          />
          {comparison && (
            <div role="status" className="ia-actual">
              <h3 className={comparison.next.summary.passed ? 'pass' : 'fail'}>
                New run · {comparison.next.summary.passed ? 'Passed' : 'Failed'}{' '}
                · {comparison.next.summary.valid}/{raw.total} correct
              </h3>
              {(['fixed', 'regressed', 'unresolved'] as const).map((k) => (
                <p key={k}>
                  {k} · {comparison[k].length} {comparison[k].join(', ')}
                </p>
              ))}
              <p>Unplanned actions · {comparison.next.summary.unexpected}</p>
            </div>
          )}
        </details>
        <div className="ia-export">
          <button
            onClick={() =>
              save('agentarena-report.json', {
                ...report,
                selectedReplay: view,
                comparison,
              })
            }
          >
            <Download /> Report
          </button>
          <button onClick={() => save('agentarena-trace.json', trace)}>
            <FileJson /> Original trace
          </button>
        </div>
      </div>
      {source === 'demo' && (!mask || matched) && (
        <div className="ia-proof">
          <Verification
            config={demoConfig}
            outcomes={{ baseline: raw, recovery: best }}
          />
        </div>
      )}
    </>
  )
}

export function Inspector({ route }: { route: string }) {
  const channel = useChannel()
  const [custom, setCustom] = useState<Trace>()
  const upload = route === 'inspect'
  const active = examples.find((e) => e.id === route) ?? examples[0]
  return (
    <div className="challenge inspector">
      <nav>
        <div className="wrap">
          <Brand />
          <a className="right" href="#stress">
            <FlaskConical />
            Stress test
          </a>
          <a href="#play">
            <Swords />
            Play challenge
          </a>
          <a className="audit-link" href="#live">
            <Radio />
            {channel?.active ? 'Live now' : 'Watch duel'}
          </a>
        </div>
      </nav>
      <main className="wrap">
        <div className="ia-intro">
          <div className="ia-kicker">
            <i /> Agent reliability lab
            <a className="ia-board ia-battle" href="#battle">
              <Swords /> Agent battles
            </a>
            <a className="ia-board" href="#reliability">
              <Trophy /> Leaderboard <ArrowRight />
            </a>
          </div>
          <h1>
            Catch costly <em>AI mistakes.</em>
          </h1>
          <p>
            Compare what an agent actually did with what you approved. Replay
            the same actions to test a fix.{' '}
            <a className="green" href="#proof">
              See the 75-credit double refund →
            </a>
          </p>
        </div>
        <div className="ia-tabs">
          {examples.map(({ id, icon: Icon, name }) => (
            <a
              key={id}
              href={'#' + id}
              aria-current={!upload && active.id === id ? 'page' : undefined}
            >
              <Icon />
              {name}
            </a>
          ))}
          <a href="#inspect" aria-current={upload ? 'page' : undefined}>
            <FileJson />
            Test your agent
          </a>
        </div>
        {upload ? (
          custom ? (
            <>
              <div className="ia-source">
                Imported trace · {custom.effects.length} actions{' '}
                <button onClick={() => setCustom(undefined)}>
                  Change file
                </button>
              </div>
              <Analysis trace={custom} source="custom" />
            </>
          ) : (
            <RunInput onRun={setCustom} />
          )
        ) : (
          <>
            <div className="ia-source">{active.description}</div>
            <Analysis trace={active.trace} source={active.id} />
          </>
        )}
        <div className="more">
          <a href="#live">
            <Radio />
            Watch the live arena
          </a>
          <a href="#simulator">
            <FlaskConical />
            Simulate failures
          </a>
          <a href="#lab">
            <Bot />
            Inspect tool calls
          </a>
          <a href="#duel">
            <Swords />
            Host a duel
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
