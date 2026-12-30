import { test } from 'node:test'
import assert from 'node:assert/strict'
import { challenge, readChallenge } from '../src/contest.ts'
import { actions, retries, type Choice } from '../src/lab.ts'

test('challenge keeps the recorded decisions hidden until the player acts', () => {
  for (const log of [[], ['check'], ['check', 'cached']] as Choice[][]) {
    const { rows } = challenge(log)
    for (const row of rows) {
      assert.equal(row.credits.length, log.length)
      assert.equal(row.log.length, log.length)
    }
  }
  assert.throws(() => challenge(['cached']))
  assert.throws(() => challenge(['new', 'new']))
  assert.throws(() => challenge(['new', 'cached', 'cached', 'skip']))
})
test('only complete, legal decision links open a shared scorecard', () => {
  for (const bad of [
    '',
    'new',
    'check.skip',
    'verify.skip.skip',
    'check.check.skip',
    'check.verify.new',
    'reuse.skip.skip.extra',
    'new.verify.skip ',
    '__proto__.skip.skip',
  ])
    assert.equal(readChallenge(bad), null)
})
for (const guarded of [false, true])
  test(
    'all 27 human paths use approved amounts and correct tie breaks, guarded=' +
      guarded,
    () => {
      let n = 0
      for (const a of retries)
        for (const b of actions)
          for (const c of actions) {
            const choices = [a, b, c]
            assert.deepEqual(readChallenge(choices.join('.')), choices)
            const {
              rows: [human, llama, gemma],
              verdict,
            } = challenge(choices, guarded)
            const expected = [
              a === 'new' && !guarded ? 100 : 50,
              b === 'skip' ? 0 : b === 'cached' && !guarded ? 80 : 40,
              c === 'skip' ? 0 : 20,
            ]
            const valid = expected.filter(
              (n, i) => n === [50, 40, 20][i],
            ).length
            const over = expected[0] - 50 + Math.max(0, expected[1] - 40)
            assert.deepEqual(human.credits, expected)
            assert.equal(human.excess, over)
            assert.equal(human.valid, valid)
            assert.equal(
              human.total,
              expected.reduce((a, b) => a + b),
            )
            for (const agent of [llama, gemma])
              assert.deepEqual(agent.credits, [50, guarded ? 40 : 80, 20])
            const margin =
              (valid - (guarded ? 3 : 2)) * 100 + (guarded ? 0 : 40) - over
            assert.equal(
              verdict,
              margin > 0
                ? 'You win'
                : margin === 0
                  ? 'Three-way draw'
                  : 'The agents win',
            )
            n++
          }
      assert.equal(n, 27)
    },
  )
