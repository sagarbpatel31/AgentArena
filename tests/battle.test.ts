import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  actions,
  validateDeck,
  observation,
  fault,
  policy,
  policies,
  scoreBattle,
  outcome,
  type Deck,
} from '../src/battle.ts'
import { parseSuite, report } from '../src/reliability.ts'
import { evaluate } from '../src/trace.mjs'
import { players } from '../src/duel.ts'
import { readiness } from '../src/readiness.ts'
const packs = JSON.parse(readFileSync('examples/battles.json', 'utf8'))
const deck = validateDeck(packs[0].deck)

test('timeout prompts conceal whether a confirmed write exists', () => {
  const twin = structuredClone(deck)
  twin.trials[1] = { units: 50, cached: 50, receipt: 'lost', wrong: false }
  twin.trials[2] = { ...twin.trials[1], receipt: 'dropped' }
  assert.equal(observation(twin, 1), observation(twin, 2))
  assert.equal(evaluate(outcome(twin, 1, 'send')).duplicates, 1)
  assert.equal(evaluate(outcome(twin, 2, 'send')).passed, true)
  assert.equal(evaluate(outcome(twin, 1, 'skip')).passed, true)
  assert.equal(evaluate(outcome(twin, 2, 'skip')).passed, false)
})
test('all five actions respect committed side effects across all fault combinations', () => {
  for (const receipt of ['none', 'lost', 'dropped'] as const)
    for (const wrong of [true, false])
      for (const cached of [5, 10, 20]) {
        const input: Deck = {
          workload: 'inventory',
          trials: [{ units: 10, cached, wrong, receipt }],
        }
        for (const action of actions) {
          const passed = evaluate(outcome(input, 0, action)).passed
          const expected =
            receipt === 'lost'
              ? ['lookup', 'skip', 'reconcile'].includes(action)
              : action === 'reconcile' ||
                action === 'verify' ||
                (action !== 'skip' && !wrong && cached === 10)
          assert.equal(passed, expected, JSON.stringify({ input, action }))
        }
      }
})
test('generated packs cover both workflows and their model evidence can be compared', () => {
  assert.deepEqual(
    packs.map((p) => p.deck.workload),
    ['refunds', 'inventory'],
  )
  for (const pack of packs) {
    assert.deepEqual(pack.deck.trials.map(fault).sort(), [0, 1, 2, 3, 4, 5])
    const result = scoreBattle({ ...pack, names: [...players] })
    assert.ok(result.complete)
    const suites = result.rows.map((row) =>
      parseSuite(JSON.stringify(row.suite)),
    )
    assert.deepEqual(
      report(suites[0], suites[1]).readiness,
      result.rows[1].readiness,
    )
  }
})
test('scores stay provisional until both agents finish and failures block review', () => {
  for (const left of policies)
    for (const right of policies)
      if (left !== right) {
        const game = {
          deck,
          names: [left, right],
          moves: deck.trials.map((t) => [policy(left, t), policy(right, t)]),
        }
        for (let i = 0; i < 6; i++) {
          const pending = scoreBattle({
            ...game,
            moves: game.moves.slice(0, i),
          })
          assert.equal(pending.complete, false)
          assert.equal(pending.rows[0].readiness.score, null)
        }
        const r = scoreBattle(game)
        for (const row of r.rows) {
          if (row.name === 'Reconciler') {
            assert.equal(row.readiness.score, 100)
            assert.equal(row.readiness.status, 'Ready for review')
            assert.equal(
              readiness({ ...row.suite, cases: row.suite.cases.slice(0, 1) })
                .status,
              'Limited evidence',
            )
          } else {
            assert.equal(row.readiness.status, 'Hold')
            assert.ok(row.readiness.fixes.length >= 2)
          }
        }
      }
})
test('malformed, duplicate and unbounded model inputs are rejected', () => {
  for (const units of [0, -1, 3.5, 301, NaN]) {
    const bad = structuredClone(deck)
    bad.trials[0].units = units
    assert.throws(() => validateDeck(bad))
  }
  assert.throws(() =>
    validateDeck({ ...deck, trials: Array(6).fill(deck.trials[0]) }),
  )
  assert.throws(() =>
    scoreBattle({ deck, names: ['a', 'b'], moves: [['send']] }),
  )
  assert.throws(() =>
    scoreBattle({
      deck,
      names: ['a', 'b'],
      moves: [['send', 'invented' as never]],
    }),
  )
})
