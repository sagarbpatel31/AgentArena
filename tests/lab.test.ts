import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { model, nextTurn, replay, type Choice } from '../src/lab.ts'
import { parseTrace, evaluate } from '../src/trace.mjs'

test('recorded Llama tool calls reproduce the captured ledger', () => {
  const data = readFileSync('examples/llama-refunds.json', 'utf8')
  const capture = JSON.parse(data)
  assert.equal(capture.model, model)
  const raw = replay(capture.choices, false)
  assert.deepEqual(raw.trace, parseTrace(data))
  assert.equal(raw.excess, 40)
  assert.equal(raw.valid, 2)
  assert.equal(raw.totalCredits, 150)
  assert.equal(replay(capture.choices, true).totalCredits, 110)
})

test('all 63 complete decision paths match independent refund expectations', () => {
  let count = 0
  const operations = ['cached', 'verify', 'skip'] as const
  for (const a of operations)
    for (const b of operations)
      for (const c of operations) {
        for (const retry of (a === 'skip'
          ? [null]
          : ['check', 'new', 'reuse']) as (Choice | null)[]) {
          const log: Choice[] = retry ? [a, retry, b, c] : [a, b, c]
          count++
          assert.equal(nextTurn(log), null)
          for (const guarded of [true, false]) {
            const run = replay(log, guarded)
            const expected = [
              a === 'skip' ? 0 : !guarded && retry === 'new' ? 100 : 50,
              b === 'skip' ? 0 : !guarded && b === 'cached' ? 80 : 40,
              c === 'skip' ? 0 : 20,
            ]
            const correct = expected.filter(
              (n, i) => n === [50, 40, 20][i],
            ).length
            assert.equal(run.valid, correct)
            assert.equal(run.missing, expected.filter((n) => !n).length)
            assert.equal(run.duplicates, Number(expected[0] === 100))
            assert.equal(
              run.excess,
              (expected[0] === 100 ? 50 : 0) + (expected[1] === 80 ? 40 : 0),
            )
            assert.deepEqual(
              run.byTarget.map((rows) =>
                rows.reduce((sum, row) => sum + row.units, 0),
              ),
              expected,
            )
            assert.equal(
              run.totalCredits,
              expected.reduce((a, b) => a + b),
            )
            const trace = parseTrace(JSON.stringify(run.trace))
            assert.equal(evaluate(trace).passed, correct === 3)
          }
        }
      }
  assert.equal(count, 63)
})

test('invalid, misordered and surplus calls do not issue refunds', () => {
  for (const row of [
    ['reuse'],
    ['cached', 'verify'],
    ['skip', 'new'],
    ['skip', 'skip', 'skip', 'cached'],
    ['bogus'],
  ]) {
    assert.throws(() => replay(row as Choice[], false), /Invalid decision/)
  }
  assert.equal(replay([], true).trace.effects.length, 0)
})
