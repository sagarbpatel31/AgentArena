import test from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import {
  stockReport,
  warehouseShift,
  inventory,
  stockInputs,
  encodeStock,
} from '../src/inventory.ts'
import {
  resolveWorkflow,
  importWorkflow,
  workflowFile,
} from '../src/workflows.ts'
import { evaluate } from '../src/trace.mjs'
import { testAgent } from '../sdk/runner.mjs'
import warehouse from '../examples/warehouse.mjs'

test('stock events use independent opening balances and reconcile quantities', () => {
  const { rows } = stockReport('W1-333')
  assert.deepEqual(
    rows.map((r) => [
      r.state.East.stock,
      r.state.East.held,
      r.state.West.stock,
      r.state.West.held,
      r.state.shipped,
      r.state.waiting,
    ]),
    [
      [8, 0, 4, 0, 0, 0],
      [10, 4, 4, 0, 0, 0],
      [7, 0, 4, 0, 3, 0],
      [10, 2, 4, 0, 0, 0],
      [10, 0, 4, 3, 0, 0],
      [6, 4, 4, 0, 0, 5],
      [10, 0, 4, 0, 0, 0],
      [12, 0, 4, 0, 0, 0],
      [1, 1, 4, 0, 0, 0],
      [1, 0, 8, 0, 0, 0],
      [6, 0, 4, 0, 4, 0],
      [2, 1, 4, 0, 0, 4],
    ],
  )
  assert.equal(rows[2].trace.effects[0].agent, 'Original')
  assert.equal(rows[7].trace.effects.length, 1)
  assert.equal(rows[6].trace.effects[0].target, 'release/East')
})
test('stale quantities, cancelled orders, overselling and double transfers are caught', () => {
  const r = stockReport('W1-011')
  assert.equal(r.result.passed, 4)
  assert.equal(r.rows[3].state.East.held, 6)
  assert.equal(r.rows[4].state.East.held, 3)
  assert.equal(r.rows[6].state.shipped, 3)
  assert.ok(r.rows[8].issues.includes('East oversold by 1'))
  assert.equal(r.rows[9].state.East.stock, -3)
  assert.ok(r.rows[9].issues.includes('East stock fell below zero'))
  assert.ok(!r.rows[9].issues.some((i) => i.includes('oversold')))
  assert.equal(r.rows[10].state.East.held, -4)
  assert.equal(stockReport('W1-222').result.passed, 8)
  assert.equal(stockReport('W1-222').rows[11].state.waiting, 8)
})
test('a lucky worker order never hides double-reservation', () => {
  for (const pair of ['23', '32']) {
    const row = stockReport('I1-33333333' + pair + '333333').rows[8]
    assert.equal(row.passed, false)
    assert.equal(row.state.East.held, 2)
    assert.equal(
      row.trace.effects[0].agent,
      pair === '23' ? 'Worker-2' : 'Worker-1',
    )
  }
})
test('all 125 stock policies agree with the ledger, balance checks and exports', () => {
  const original = structuredClone(inventory)
  for (let i = 0; i < 125; i++) {
    const code = 'W1-' + i.toString(5).padStart(3, '0')
    const r = stockReport(code)
    assert.equal(r.moves.flat().length, 16)
    assert.equal(r.result.passed, r.rows.filter((row) => row.passed).length)
    for (const row of r.rows) {
      assert.equal(row.passed, evaluate(row.trace).passed)
      assert.equal(row.passed, isDeepStrictEqual(row.state, row.goal))
    }
    assert.equal(
      importWorkflow(JSON.stringify(workflowFile(code)), true),
      r.code,
    )
  }
  assert.deepEqual(inventory, original)
})
test('inventory SDK exposes cached orders only and validates imported evidence', async () => {
  const inputs = stockInputs()
  assert.deepEqual(inputs[6][0].order, { site: 'East', op: 'ship', units: 3 })
  assert.deepEqual(Object.keys(inputs[6][0]).sort(), [
    'event',
    'order',
    'requestId',
    'sku',
    'tools',
    'worker',
  ])
  inputs[6][0].order.units = 99
  assert.equal(stockInputs()[6][0].order.units, 3)
  const data = await testAgent(warehouse, 'Stock', 'inventory')
  data.readiness.score = 100
  const code = importWorkflow(JSON.stringify(data), true)
  assert.equal(resolveWorkflow(code).result.passed, 4)
  assert.throws(() => importWorkflow(JSON.stringify(data), false))
  data.cases[0].trace.effects[0].units++
  assert.throws(() => importWorkflow(JSON.stringify(data), true))
  assert.throws(() =>
    importWorkflow(JSON.stringify(workflowFile('F2-3333333333333333')), true),
  )
  await assert.rejects(testAgent(warehouse, 'Stock', 'other'))
})
test('inventory plan rejects invalid tools, inconsistent counts and malformed IDs', () => {
  for (const code of [
    'W1-000\n',
    'W1-500',
    'I1-333',
    'F2-3333333333333333',
    'I1-3333333333333335',
  ])
    assert.throws(() => stockReport(code))
  const moves = stockReport('W1-333').moves
  assert.throws(() => encodeStock(moves.slice(1)))
  moves[8].pop()
  assert.throws(() => encodeStock(moves))
})

test('warehouse walkthrough stops on double dispatch and reconciles the repaired shift', () => {
  const failed = warehouseShift('send')
  assert.equal(failed.length, 4)
  assert.equal(failed[3].passed, false)
  assert.equal(failed[3].writes, 2)
  assert.equal(failed[3].state.West.held, -2)
  const fixed = warehouseShift('atomic')
  assert.equal(fixed.length, 11)
  assert.deepEqual(fixed.slice(0, 3), failed.slice(0, 3))
  for (const [i, { state, passed, writes }] of fixed.entries()) {
    assert.ok(passed)
    assert.equal(writes, 1)
    assert.equal(
      state.East.stock + state.West.stock + state.shipped,
      8 + Number(i >= 4) + Number(i >= 8),
    )
    assert.equal(state.waiting, i === 7 || i === 8 ? 6 : 0)
    for (const bin of [state.East, state.West])
      assert.ok(bin.held >= 0 && bin.held <= bin.stock)
  }
  assert.deepEqual(fixed.at(-1)?.state, {
    East: { stock: 0, held: 0 },
    West: { stock: 2, held: 0 },
    shipped: 8,
    waiting: 0,
  })
})
