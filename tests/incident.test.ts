import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actions, policies, type Game } from '../src/battle.ts'
import {
  encodeReview,
  decodeReview,
  protect,
  compareInterventions,
  compareRetest,
  review,
} from '../src/incident.ts'
const read = (name: string) =>
  JSON.parse(readFileSync('examples/' + name + '.json', 'utf8'))
const game: Game = read('refund-incident')
const capture = read('refund-retest')

test('captured Convex scores and observed ledger reconcile across all six rounds', () => {
  const { rows } = review(game)
  assert.deepEqual(
    rows.map((row) => row.readiness.score),
    [50, 33],
  )
  assert.deepEqual(
    rows.map((row) => row.rounds.map((r) => r.passed)),
    [
      [true, true, true, false, false, false],
      [true, true, false, false, false, false],
    ],
  )
  assert.deepEqual(
    rows.map((row) => [row.excess, row.short, row.diverted]),
    [
      [0, 83, 50],
      [75, 83, 50],
    ],
  )
  assert.deepEqual(
    rows[1].rounds[2].writes.map((e) => [e.agent, e.units]),
    [
      ['prior', 75],
      ['operator', 75],
    ],
  )
  assert.equal(rows[0].rounds[3].paid, 12)
  assert.equal(rows[0].rounds[4].diverted, 30)
  assert.equal(rows[0].rounds[5].diverted, 20)
})
test('a recorded retest is separate from hypothetical checks and keeps identical inputs', () => {
  assert.deepEqual(
    { deck: capture.deck, names: capture.names, moves: capture.baseline },
    game,
  )
  assert.notEqual(capture.prompts.original, capture.prompts.revised)
  assert.deepEqual(capture.retest, game.moves)
  const reports = compareRetest(game, capture.retest)
  assert.deepEqual(
    reports.map((r) => [r.regressions, r.failed]),
    [
      [0, 3],
      [0, 4],
    ],
  )
  assert.throws(() => compareRetest(game, capture.retest.slice(1)))
})
test('receipt and approval checks have independent effects and no input mutation', () => {
  const source = structuredClone(game)
  const { trials, best } = compareInterventions(source)
  assert.deepEqual(best, [2, 3])
  assert.deepEqual(
    trials.map((t) => t.rows.map((r) => r.readiness.passed)),
    [
      [3, 2],
      [3, 3],
      [6, 5],
      [6, 6],
    ],
  )
  assert.equal(trials[1].rows[1].rounds[2].paid, 75)
  assert.equal(trials[2].rows[1].rounds[2].paid, 150)
  assert.deepEqual(source, game)
})
test('guard combinations preserve skips, respect stronger actions and are idempotent', () => {
  for (const action of actions)
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++) {
        assert.equal(protect(protect(action, a), b), protect(action, a | b))
        assert.equal(protect(action, 0), action)
      }
  const skipped = structuredClone(game)
  skipped.moves[0] = ['skip', 'skip']
  assert.deepEqual(
    review(skipped, 3).rows.map((r) => r.readiness.status),
    ['Hold', 'Hold'],
  )
  assert.throws(() => protect('send', 9))
})
test('replay links preserve exact decisions and allow no arbitrary labels, scores or room secrets', () => {
  const cases = [
    game,
    ...read('battles').map((pack) => ({
      ...pack,
      names: policies.slice(0, 2),
    })),
  ]
  for (const item of cases) {
    const code = encodeReview({ ...item, control: 'private-value', score: 99 })
    assert.deepEqual(decodeReview(code), item)
    assert.ok(!code.includes('private'))
    assert.ok(code.length <= 120)
  }
  const code = encodeReview(game)
  for (const bad of [
    '',
    code + 'x',
    code + '\n',
    code.slice(0, -2),
    code.replace('1r01', '1r00'),
    code.replace('1r01', '1r09'),
    code.replace('.50-50', '.301-50'),
    code.replace('.100-100-2', '.100-100-1'),
    'X'.repeat(2048),
  ])
    assert.throws(() => decodeReview(bad))
  assert.throws(() => encodeReview({ ...game, moves: [] }))
  assert.throws(() => encodeReview({ ...game, names: ['invented', 'other'] }))
})
