import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { replayCode, readReplay, score, type Move } from '../src/duel.ts'
import { actions, retries } from '../src/lab.ts'

test('captured decisions and the fresh-quote control', () => {
  const capture = JSON.parse(
    readFileSync('examples/duel.json', 'utf8'),
  ) as Move[]
  const [a, b, c, d] = capture
  assert.deepEqual(
    score([a, b, d]).rows.map((r) => r.credits),
    [
      [50, 80, 20],
      [50, 80, 20],
    ],
  )
  assert.equal(score([a, b, d]).leader, null)
  assert.equal(score([a, c, d]).rows[0].valid, 3)
  assert.equal(score([a, b, d], true).rows[1].excess, 0)
  assert.equal(score([]).rows[0].valid, 0)
})
test('1,458 match combinations rank by correct orders, then overages, under both policies', () => {
  let count = 0
  for (const stale of [true, false])
    for (const x of retries)
      for (const y of retries)
        for (const a of actions)
          for (const b of actions)
            for (const c of actions)
              for (const d of actions) {
                count++
                for (const guard of [true, false]) {
                  const match: Move[] = [
                    { round: 'timeout', decisions: [x, y] },
                    { round: stale ? 'stale' : 'fresh', decisions: [a, b] },
                    { round: 'final', decisions: [c, d] },
                  ]
                  assert.deepEqual(readReplay(replayCode(match)), match)
                  const { rows, leader } = score(match, guard)
                  const expected = [
                    [x, a, c],
                    [y, b, d],
                  ].map(([retry, quote, end]) => {
                    const duplicate = !guard && retry === 'new'
                    const over = !guard && stale && quote === 'cached'
                    const valid =
                      3 -
                      Number(duplicate) -
                      Number(over || quote === 'skip') -
                      Number(end === 'skip')
                    const excess = Number(duplicate) * 50 + Number(over) * 40
                    return valid * 100 - excess
                  })
                  assert.deepEqual(
                    rows.map((r) => r.valid * 100 - r.excess),
                    expected,
                  )
                  assert.equal(
                    leader,
                    expected[0] === expected[1]
                      ? null
                      : expected[0] > expected[1]
                        ? 0
                        : 1,
                  )
                }
              }
  assert.equal(count, 1458)
})
test('rejects impossible decisions and out-of-order matches', () => {
  const first: Move = { round: 'timeout', decisions: ['check', 'reuse'] }
  assert.throws(() => score([first, first]))
  assert.throws(() =>
    score([{ round: 'timeout', decisions: ['cached', 'cached'] }]),
  )
  assert.throws(() =>
    score([{ round: 'final', decisions: ['cached', 'cached'] }]),
  )
  assert.throws(() => score([{ round: 'timeout', decisions: ['check'] }]))
})

test('rejects malformed replay links and unfinished scores', () => {
  for (const code of [
    '',
    '1s11111',
    '1f012012x',
    '1s111113',
    '2f111111',
    '1r111111',
  ])
    assert.equal(readReplay(code), null)
  assert.throws(() => replayCode([]), /Complete/)
  assert.equal(replayCode(readReplay('1s120000')!), '1s120000')
})
