import { inspect, type Inspection } from './breaker.ts'
import { suggest, type Proposal } from './repair.ts'

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
function bar(score: number, total: number, label: string) {
  return (
    '<div class="metric">' +
    label +
    '<strong>' +
    score +
    '/' +
    total +
    '</strong><div class="track"><div class="' +
    (score === total ? 'pass' : 'hold') +
    '" style="width:' +
    (score / total) * 100 +
    '%"></div></div></div>'
  )
}
function ledger(r: Inspection['baseline'][number]) {
  return (
    r.trace.effects
      .map((e) => e.units + ' → ' + escapeText(e.target))
      .join(' + ') || 'No writes'
  )
}
function group(
  title: string,
  rows: Inspection['baseline'],
  fixed: Inspection['baseline'],
) {
  return (
    '<h2>' +
    title +
    '</h2><table><thead><tr><th>Test</th><th>Expected</th><th>Original writes</th><th>Retest</th></tr></thead><tbody>' +
    rows
      .map((r, i) => {
        const t = r.trace.tasks[0]
        return (
          '<tr><td>' +
          escapeText(r.title) +
          '</td><td>' +
          t.units +
          ' → ' +
          escapeText(t.targets[0]) +
          '</td><td class="' +
          (r.passed ? 'pass' : 'hold') +
          '">' +
          (r.passed ? 'Pass' : 'Fail') +
          ' · ' +
          ledger(r) +
          (r.passed ? '' : '<br>' + escapeText(r.issues.join(' · '))) +
          '</td><td class="pass">' +
          (fixed[i].passed ? 'Pass' : 'Fail') +
          ' · ' +
          ledger(fixed[i]) +
          '</td></tr>'
        )
      })
      .join('') +
    '</tbody></table>'
  )
}
export function reliabilityReport(rule: string, proposal?: Proposal) {
  const before = inspect(rule)
  const { after, changes, source, explanation } = suggest(before, proposal)
  const topic = before.stock ? 'Inventory' : 'Refunds'
  const decision = before.passed
    ? 'Proceed to staging'
    : 'Hold ' + rule + ' · Test ' + after.rule + ' in staging'
  const provenance =
    source === 'model'
      ? 'Recorded model proposal · ' + escapeText(proposal!.model)
      : 'Local simulator'
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>AgentArena · ${rule} reliability report</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:4%;max-width:960px;font:15px/1.5 system-ui,sans-serif;color:#192b3c;background:#fff}
header{background:#10232e;color:#eafffc;border-radius:18px;padding:4%}header b{letter-spacing:.1em;color:#7df4d3}h1,h2{letter-spacing:-.04em;margin:12px 0}h2{margin-top:24px}article{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:16px 0}
.metric{border:1px solid #c5d3db;border-radius:12px;padding:12px}strong{display:block;font-size:22px}.track{margin-top:6px;background:#e3e9ee;border-radius:5px;overflow:hidden}.track div{height:8px}
.pass{color:#086555}.hold{color:#ad331f}.track .pass{background:#09876c}.track .hold{background:#d45840}
table{border-collapse:collapse;width:100%;font-size:13px;table-layout:fixed;overflow-wrap:anywhere}th,td{text-align:left;border-bottom:1px solid #dbe3ec;vertical-align:top;padding:8px}th{background:#edf3f7}
small{display:block;color:#42566c;margin:12px 0}aside{background:#edf8f5;padding:16px;border-left:4px solid #09876c}
@media(max-width:500px){body{font-size:13px}th,td{padding:4px;font-size:11px}h1{font-size:22px}}
@media print{body{padding:0;font-size:11px;print-color-adjust:exact}header{padding:12px}tr,article,aside{break-inside:avoid}h2{break-after:avoid}td,th{padding:4px;font-size:10px}table+h2{break-before:page}}
</style><body>
<header><b>AGENTARENA / ${topic.toUpperCase()} · RACE-1</b><h1>Reliability report · ${rule}</h1>${decision}</header>
<article>${bar(before.original, 12, 'Original cases')}${bar(before.hardened, 8, 'Two-worker cases')}${bar(after.original, 12, 'Retest · original')}${bar(after.hardened, 8, 'Retest · two workers')}</article>
<aside><strong>${before.hidden} newly failing cases${before.stock ? '' : ' · ' + before.excess + ' excess credits'}</strong>The original suite stays fixed. Each extra test repeats a single-worker case with two workers starting together. ${before.stock ? 'Quantities describe individual stock movements.' : 'Excess sums positive differences above each approved amount across the eight extra tests.'}</aside>
<h2>${rule} → ${after.rule}</h2>
${changes.map((c) => '<b>' + c.event + '</b> · ' + c.from + ' → ' + c.to).join('<br>')}
<p>${escapeText(explanation)}</p><small>${provenance} · 20 simulated checks · ${rule === after.rule ? 'Unchanged policy' : 'No new failures'}</small>
<p>Before production, verify one durable write per request ID with two real workers, concurrent retries and a crash after commit. Compare actual ${before.stock ? 'warehouse balances' : 'payments'} with approved requests. These tests cover a bounded simulation only.</p>
${group('Two-worker tests', before.faults, after.faults)}
${group('Original tests', before.baseline, after.baseline)}
<small>AgentArena · ${before.version} · ${topic} · ${rule} / ${after.rule} · Print to save as PDF</small></body></html>`
}
