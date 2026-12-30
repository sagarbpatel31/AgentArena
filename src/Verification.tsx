import { useState } from 'react'
import { benchmark, type Config } from './engine'

type Check = { valid: number; excess: number; missing: number }
export function Verification({
  config,
  outcomes,
}: {
  config: Config
  outcomes?: { baseline: Check; recovery: Check }
}) {
  const url = import.meta.env.VITE_CONVEX_URL
  const [state, setState] = useState<
    'idle' | 'checking' | 'verified' | 'mismatch' | 'offline'
  >('idle')
  if (!url) return null
  async function verify() {
    setState('checking')
    try {
      const { timeout, stale, crash } = config
      const response = await fetch(new URL('/api/mutation', url), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: 'benchmarks:verify',
          args: {
            scenario: config.scenario ?? 'airline',
            timeout,
            stale,
            crash,
          },
          format: 'json',
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw Error('Verification unavailable')
      const { status, value } = await response.json()
      if (status !== 'success' || !value) throw Error('No results')
      const expected = benchmark(config)
      const matches = (['baseline', 'recovery'] as const).every((policy) => {
        // Compare the visible trace results locally. Imported actions never go to Convex.
        const row = outcomes?.[policy]
        return (
          (!row ||
            (['excess', 'valid', 'missing'] as const).every(
              (k) => row[k] === value[policy]?.[k],
            )) &&
          Object.entries(expected[policy]).every(
            ([k, n]) => value[policy]?.[k] === n,
          )
        )
      })
      setState(matches ? 'verified' : 'mismatch')
    } catch {
      setState('offline')
    }
  }
  if (state === 'verified')
    return (
      <strong className="verification green">
        Both runs verified by Convex
      </strong>
    )
  return (
    <div className="verification">
      <button
        className="outline"
        disabled={state === 'checking'}
        onClick={verify}
      >
        {state === 'checking' ? 'Checking…' : 'Verify on Convex'}
      </button>
      {state === 'offline' && <small>Server unavailable. Try again.</small>}
      {state === 'mismatch' && (
        <small className="red">Results differ. Check versions.</small>
      )}
    </div>
  )
}
