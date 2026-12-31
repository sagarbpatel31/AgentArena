import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  defaultStrategy,
  encodeSuite,
  decodeSuite,
  stress,
  stressScore,
  strategyFromMoves,
  masks,
} from '../src/stress.ts'
import { simulate, toTrace, initial } from '../src/engine.ts'
import { replay } from '../src/lab.ts'

test('all 5,184 combinations match the approval contract, including missing actions', () => {
  const codes = new Set<string>()
  for (let n = 0; n < 81; n++)
    for (let guards = 0; guards < 8; guards++) {
      const digits = n.toString(3).padStart(4, '0')
      const code = '1' + digits + guards
      const { strategy } = decodeSuite(code)
      assert.equal(encodeSuite(strategy, guards), code)
      codes.add(code)
      const { current, best } = stress(strategy, guards)
      assert.deepEqual(stressScore(code), current.score)
      assert.ok(best.score.passed >= current.score.passed)
      let pass = 0,
        correct = 0,
        missing = 0,
        worst = 0
      for (const row of current.cases) {
        const m = row.faults
        const lost = (m & 1) !== 0,
          old = (m & 2) !== 0,
          stopped = (m & 4) !== 0
        const second = digits[old ? 1 : 2]
        const paid = [
          lost && digits[0] === '0' && !(guards & 1) ? 100 : 50,
          second === '2' ? 0 : old && second === '0' && !(guards & 2) ? 80 : 40,
          digits[3] === '2' || (stopped && !(guards & 4)) ? 0 : 20,
        ]
        const valid = paid.filter((v, i) => v === [50, 40, 20][i]).length
        if (valid === 3) pass++
        correct += valid
        missing += paid.filter((v) => v === 0).length
        worst = Math.max(worst, paid[0] - 50 + Math.max(0, paid[1] - 40))
        assert.deepEqual(
          row.events.map((e) => e.paid),
          paid,
        )
        assert.equal(row.valid, valid)
        assert.equal(row.passed, valid === 3)
      }
      assert.deepEqual(current.score, { passed: pass, correct, missing, worst })
    }
  assert.equal(codes.size, 648)
})
test('retry bot agrees with existing simulator with and without recovery', () => {
  const { baseline, best } = stress(defaultStrategy, 0)
  assert.deepEqual(baseline.minimal, [1, 2, 4])
  assert.equal(baseline.score.passed, 1)
  assert.equal(best.guards, 7)
  assert.equal(best.score.passed, 8)
  for (const recovery of [true, false])
    for (const m of masks) {
      const frames = simulate({
        ...initial,
        scenario: 'refunds',
        timeout: !!(m & 1),
        stale: !!(m & 2),
        crash: !!(m & 4),
        recovery,
      })
      assert.deepEqual(
        (recovery ? best : baseline).cases[m].trace,
        toTrace(frames.at(-1)!.ledger, 'refunds'),
      )
    }
})
test('captured duel choices reproduce model replays and need just two safeguards', () => {
  const moves = JSON.parse(readFileSync('examples/duel.json', 'utf8'))
  for (const player of [0, 1] as const) {
    const strategy = strategyFromMoves(moves, player)
    const { baseline, best } = stress(strategy, 0)
    assert.equal(baseline.score.passed, 2)
    assert.equal(best.guards, 6)
    assert.deepEqual(baseline.minimal, [2, 4])
    for (const stale of [false, true])
      for (const guarded of [false, true]) {
        const expected = replay(
          ['cached', strategy[0], strategy[stale ? 1 : 2], strategy[3]],
          guarded,
          stale,
        )
        const observed = (guarded ? best : baseline).cases[stale ? 3 : 1]
        assert.equal(observed.valid, expected.valid)
        assert.equal(observed.excess, expected.excess)
      }
  }
  assert.throws(() => strategyFromMoves(moves.slice(1), 0))
  assert.throws(() => strategyFromMoves([...moves.slice(1), moves[1]], 1))
  moves[0].decisions[1] = 'cached'
  assert.throws(() => strategyFromMoves(moves, 0))
})
test('skips cannot be repaired and a failure without faults is minimal', () => {
  const { best } = stress(['check', 'cached', 'cached', 'skip'], 0)
  assert.equal(best.score.passed, 0)
  assert.equal(best.score.missing, 8)
  assert.deepEqual(best.minimal, [0])
  assert.equal(best.guards, 2)
  assert.deepEqual(stress(defaultStrategy, 3).current.minimal, [4])
})
test('invalid share codes and policies are rejected', () => {
  for (const code of [
    '',
    '100008',
    '100000x',
    '1a0001',
    '100030',
    '200000',
    '100000\n',
    '10000',
  ])
    assert.throws(() => decodeSuite(code))
  for (const guard of [NaN, -1, 1.5, 8])
    assert.throws(() => stress(defaultStrategy, guard))
})
