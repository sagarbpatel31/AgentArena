import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { summary } from '../src/engine.ts'

const data = JSON.parse(readFileSync('src/impact.json', 'utf8'))
for (const scenario of ['airline', 'refunds'] as const) {
  for (let mask = 0; mask < 8; mask++) {
    test('Mastra report ' + scenario + ' ' + mask, () => {
      const config = {
        scenario,
        timeout: !!(mask & 1),
        stale: !!(mask & 2),
        crash: !!(mask & 4),
        recovery: false,
      }
      const base = summary(config)
      const report = data[scenario + '-' + mask]
      const enabled = (['timeout', 'stale', 'crash'] as const).filter(
        (k) => config[k],
      )
      assert.equal(report.length, enabled.length)
      for (const fault of enabled) {
        const trial = summary({ ...config, [fault]: false })
        assert.deepEqual(
          report.find((row: { fault: string }) => row.fault === fault),
          {
            fault,
            extraCorrect: trial.valid - base.valid,
            avoidedDuplicates: base.duplicates - trial.duplicates,
            savedCredits:
              scenario === 'refunds' ? base.excess - trial.excess : 0,
          },
        )
      }
    })
  }
}
