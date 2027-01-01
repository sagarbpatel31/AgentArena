import {
  createEnvelope,
  serializeEnvelope,
  getEnvelopeEndpointWithUrlEncodedAuth,
  makeDsn,
  uuid4,
} from '@sentry/core'
import { runPlan } from '../src/field.ts'
import { diagnose } from '../src/advice.ts'

// The receiver gets counts and known category names only. Rebuild from the
// bounded plan rather than forwarding any external fields from the JSON file.
export function summary(code) {
  const run = runPlan(code)
  const failed = run.rows.filter((r) => !r.passed)
  if (!failed.length) return null
  const counts = {}
  for (const row of failed) {
    const reason = diagnose(row)
    counts[reason] = (counts[reason] ?? 0) + 1
  }
  return {
    level: 'error',
    platform: 'javascript',
    logger: 'agentarena',
    environment: 'simulation',
    message: 'AgentArena refund benchmark failed',
    fingerprint: ['arena-f2', ...Object.keys(counts).sort()],
    tags: { benchmark: 'F2', status: 'hold' },
    extra: { passed: run.result.passed, total: run.result.expected, counts },
  }
}
export async function notify(code, dsn, request = fetch) {
  const event = summary(code)
  if (!event || !dsn) return false
  // Sentry SaaS only. Localhost is allowed for the integration test receiver.
  if (
    !/^(?:https:\/\/[a-zA-Z0-9]+@[a-zA-Z0-9.-]+\.ingest(?:\.[a-z]+)?\.sentry\.io|http:\/\/[a-zA-Z0-9]+@127\.0\.0\.1:[0-9]+)\/[0-9]+$/.test(
      dsn,
    )
  )
    throw Error('Invalid Sentry ingest configuration')
  const url = getEnvelopeEndpointWithUrlEncodedAuth(makeDsn(dsn))
  const event_id = uuid4()
  const body = serializeEnvelope(
    createEnvelope({ event_id, sent_at: new Date().toISOString() }, [
      [{ type: 'event' }, { ...event, event_id, timestamp: Date.now() / 1000 }],
    ]),
  )
  let response
  try {
    response = await request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      body,
    })
  } catch {
    throw Error('Sentry connection failed')
  }
  if (!response.ok)
    throw Error('Sentry rejected event, HTTP ' + response.status)
  return true
}
