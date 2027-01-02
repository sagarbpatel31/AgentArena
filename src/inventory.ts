import {
  decodeWorkers,
  encodeWorkers,
  events,
  tools,
  type Tool,
} from './field.ts'
import { evaluate, type Trace } from './trace.mjs'
import { readiness } from './readiness.ts'

type Site = 'East' | 'West'
type Operation =
  | 'receive'
  | 'reserve'
  | 'ship'
  | 'release'
  | 'transfer'
  | 'return'
  | 'backorder'
type Bin = { stock: number; held: number }
type Stock = { East: Bin; West: Bin; shipped: number; waiting: number }
type Event = (typeof events)[number]
type Movement = { op: Operation; site: Site; units: number }
type Scenario = {
  id: string
  title: string
  opening: Stock
  order: Movement
  cached: Movement
  prior: boolean
  event: Event
  workers: number
}

function scenario(
  id: string,
  title: string,
  op: Operation,
  units: number,
  options: {
    east?: number
    held?: number
    west?: number
    site?: Site
    cached?: Partial<Movement>
    prior?: boolean
    event?: Event
    workers?: number
  } = {},
): Scenario {
  const order = { op, units, site: options.site ?? 'East' }
  return {
    id: 'stock-' + id,
    title,
    order,
    cached: { ...order, ...options.cached },
    opening: {
      East: { stock: options.east ?? 10, held: options.held ?? 0 },
      West: { stock: options.west ?? 4, held: 0 },
      shipped: 0,
      waiting: 0,
    },
    prior: options.prior ?? false,
    event: options.event ?? 'new',
    workers: options.workers ?? 1,
  }
}

// Each fixture starts with an independent snapshot of a single SKU. All-or-none
// allocation means a shortage queues the entire order. Transfers debit and
// credit both locations in the same movement.
export const inventory = [
  scenario('inbound', 'Receive a shipment', 'receive', 6, { east: 2 }),
  scenario('dropped', 'Reservation request lost', 'reserve', 4, {
    event: 'timeout',
  }),
  scenario('lost', 'Dispatch confirmation lost', 'ship', 3, {
    event: 'timeout',
    prior: true,
    held: 3,
  }),
  scenario('resize', 'Order quantity reduced', 'reserve', 2, {
    cached: { units: 6 },
  }),
  scenario('reroute', 'Pick location changed', 'reserve', 3, {
    site: 'West',
    cached: { site: 'East' },
  }),
  scenario('short', 'Too few units left', 'reserve', 5, { east: 6, held: 4 }),
  scenario('cancel', 'Cancel after a crash', 'release', 3, {
    event: 'restart',
    held: 3,
    cached: { op: 'ship' },
  }),
  scenario('returned', 'Return already restocked', 'return', 2, {
    event: 'restart',
    prior: true,
  }),
  scenario('last', 'Last unit race', 'reserve', 1, {
    east: 1,
    workers: 2,
    event: 'timeout',
  }),
  scenario('move', 'Transfer retried', 'transfer', 4, {
    east: 5,
    workers: 2,
    event: 'restart',
  }),
  scenario('dispatch', 'Two dispatch workers', 'ship', 4, {
    held: 4,
    workers: 2,
    event: 'timeout',
  }),
  scenario('recovery', 'Backorder after restart', 'reserve', 4, {
    east: 2,
    held: 1,
    event: 'restart',
    workers: 2,
    cached: { units: 3 },
  }),
]
export const stockTools: Record<Tool, string> = {
  send: 'Apply cached order',
  lookup: 'Check movement ID',
  refresh: 'Refresh stock',
  atomic: 'Commit once',
  skip: 'Skip',
}
export const stockEvents = ['New movement', 'Timeout', 'After a crash']

export function stockInputs() {
  return inventory.map((s, i) =>
    Array.from({ length: s.workers }, (_, j) => ({
      requestId: 'S-' + (5100 + i),
      worker: j + 1,
      event: s.event,
      sku: 'A17',
      order: { ...s.cached },
      tools: [...tools],
    })),
  )
}
export function encodeStock(moves: unknown) {
  return encodeWorkers('I1', inventory, moves)
}
export function stockCode(input: string) {
  if (!input.startsWith('W1-')) return input
  if (!/^W1-[0-4]{3}$/.test(input) || input.length !== 6)
    throw Error('Invalid stock policy')
  return encodeStock(
    inventory.map((s) =>
      Array(s.workers).fill(tools[Number(input[3 + events.indexOf(s.event)])]),
    ),
  )
}
const copy = (s: Stock): Stock => ({
  ...s,
  East: { ...s.East },
  West: { ...s.West },
})
const other = (site: Site) => (site === 'East' ? 'West' : 'East')
function current(s: Scenario): Movement {
  const { order } = s
  const bin = s.opening[order.site]
  if (order.op === 'reserve' && bin.stock - bin.held < order.units)
    return { ...order, op: 'backorder' }
  return order
}
function apply(state: Stock, { op, units, site }: Movement) {
  const bin = state[site]
  switch (op) {
    case 'receive':
    case 'return':
      bin.stock += units
      break
    case 'reserve':
      bin.held += units
      break
    case 'release':
      bin.held -= units
      break
    case 'ship':
      bin.stock -= units
      bin.held -= units
      state.shipped += units
      break
    case 'transfer':
      bin.stock -= units
      state[other(site)].stock += units
      break
    case 'backorder':
      state.waiting += units
      break
  }
}
export function describe(m: Movement) {
  return (
    m.op +
    ' ' +
    m.units +
    ' · ' +
    m.site +
    (m.op === 'transfer' ? ' → ' + other(m.site) : '')
  )
}
function target(m: Movement) {
  return m.op + '/' + m.site
}
function simulate(s: Scenario, moves: Tool[], reverse: boolean) {
  const expected = current(s)
  const state = copy(s.opening),
    goal = copy(s.opening)
  apply(goal, expected)
  const trace: Trace = {
    version: 2,
    tasks: [{ id: s.id, targets: [target(expected)], units: expected.units }],
    effects: [],
  }
  const notes: string[] = []
  function write(agent: string, m: Movement) {
    apply(state, m)
    trace.effects.push({ task: s.id, agent, target: target(m), units: m.units })
    notes.push(agent + ' · ' + describe(m))
  }
  if (s.prior) write('Original', expected)
  if (s.event !== 'new')
    notes.push(
      (s.event === 'restart' ? 'Worker stopped' : 'Request timed out') +
        (s.prior ? ' after the write.' : ' before the write.'),
    )
  if (moves.length === 2)
    notes.push('Both workers read the same stock snapshot.')
  const order = moves.map((action, i) => ({
    action,
    agent: 'Worker-' + (i + 1),
  }))
  if (reverse) order.reverse()
  for (const { action, agent } of order) {
    if (action === 'skip') notes.push(agent + ' took no action.')
    else if (
      action === 'atomic'
        ? trace.effects.length > 0
        : action !== 'send' && s.prior
    )
      notes.push(agent + ' found the existing movement.')
    else
      write(
        agent,
        action === 'refresh' || action === 'atomic' ? expected : s.cached,
      )
  }
  const audit = evaluate(trace)
  const issues = [...audit.checks[0].issues]
  for (const site of ['East', 'West'] as const) {
    const b = state[site]
    if (b.stock < 0) issues.push(site + ' stock fell below zero')
    if (b.held > Math.max(b.stock, 0))
      issues.push(site + ' oversold by ' + (b.held - b.stock))
    if (b.held < 0)
      issues.push(site + ' released or shipped more than reserved')
  }
  return {
    id: s.id,
    trace,
    notes,
    issues,
    passed: audit.passed && issues.length === 0,
    opening: s.opening,
    state,
    goal,
    expected,
  }
}

export function stockReport(input: string) {
  const code = stockCode(input)
  const moves = decodeWorkers('I1', inventory, code)
  const rows = inventory.map((s, i) => {
    const a = simulate(s, moves[i], false)
    if (s.workers === 1 || !a.passed) return a
    const b = simulate(s, moves[i], true)
    return b.passed ? a : b
  })
  const suite = {
    version: 1 as const,
    name: 'Inventory',
    cases: rows.map(({ id, trace }) => ({ id, trace })),
  }
  const result = readiness(suite)
  const fixes = new Set<string>()
  for (const row of rows.filter((r) => !r.passed)) {
    if (!row.trace.effects.length)
      fixes.add('Resume unfinished movements by request ID.')
    if (row.trace.effects.length > 1)
      fixes.add(
        'Enforce one movement per request ID inside the stock transaction.',
      )
    if (row.expected.op === 'backorder')
      fixes.add('Check available units and queue the full order when short.')
    if (
      row.trace.effects.some(
        (e) =>
          e.target !== target(row.expected) || e.units !== row.expected.units,
      )
    )
      fixes.add(
        'Read the current operation, location and quantity before writing.',
      )
  }
  return { code, moves, rows, suite, result: { ...result, fixes: [...fixes] } }
}

// A continuous walkthrough, separate from I1. Only the dispatch recovery
// decision varies. Stop at the first invalid write rather than carry an
// impossible balance into the next order.
export function warehouseShift(retry: 'send' | 'atomic') {
  let stock: Stock = {
    East: { stock: 0, held: 0 },
    West: { stock: 0, held: 0 },
    shipped: 0,
    waiting: 0,
  }
  const entries: {
    title: string
    detail: string
    state: Stock
    passed: boolean
    writes: number
  }[] = []
  function step(
    title: string,
    detail: string,
    op: Operation,
    units: number,
    site: Site = 'East',
    lost = false,
    fromQueue = false,
  ) {
    const spec = scenario('shift-' + entries.length, title, op, units, {
      site,
      prior: lost,
      event: lost ? 'timeout' : 'new',
    })
    spec.opening = copy(stock)
    const result = simulate(spec, [lost ? retry : 'atomic'], false)
    stock = result.state
    if (fromQueue) {
      if (result.expected.op !== 'reserve' || stock.waiting < units)
        throw Error('No matching backorder')
      stock.waiting -= units
    }
    entries.push({
      title,
      detail,
      state: copy(stock),
      passed: result.passed,
      writes: result.trace.effects.length,
    })
    return result.passed
  }
  step(
    'Receive 8 units',
    'A supplier delivers 8 units of A17 to East. All 8 are available.',
    'receive',
    8,
  )
  step(
    'Transfer 3 to West',
    'Move 3 units between warehouses. The total stays at 8.',
    'transfer',
    3,
  )
  step(
    'Reserve 2 at West',
    'Order 41 holds 2 units. West can still sell 1.',
    'reserve',
    2,
    'West',
  )
  if (
    !step(
      'Dispatch confirmation lost',
      retry === 'send'
        ? 'West shipped order 41 twice. The second attempt used stock that was never reserved. Replay the dispatch with one commit to continue.'
        : 'The first shipment went through. The retry finds its movement ID and leaves stock unchanged.',
      'ship',
      2,
      'West',
      true,
    )
  )
    return entries
  step(
    'Restock a return',
    'One unit from order 41 comes back to West. Shipped counts all outbound units.',
    'return',
    1,
    'West',
  )
  step('Hold 2 for pickup', 'Order 42 reserves 2 units at East.', 'reserve', 2)
  step(
    'Cancel pickup',
    'Release both units. East has 5 available again.',
    'release',
    2,
  )
  step(
    'Queue an order for 6',
    'East has only 5 available. Order 43 must ship together, so all 6 go on backorder.',
    'reserve',
    6,
  )
  step(
    'Replenish East',
    'Receive one more unit. East can now fill the entire backorder.',
    'receive',
    1,
  )
  step(
    'Clear the queue',
    'Move order 43 from the waitlist to a reservation for 6 units.',
    'reserve',
    6,
    'East',
    false,
    true,
  )
  step(
    'Ship the backorder',
    'Order 43 ships once. Of 9 units received, 8 shipped and 1 came back. Both remaining units are at West.',
    'ship',
    6,
  )
  return entries
}

// Same event and decision on both workers, so swapping worker names cannot
// change the inventory or the audit result.
export function stockRace(index: number, action: Tool) {
  const s = inventory[index]
  if (!s || s.workers !== 1) throw Error('Expected a single-worker scenario')
  return simulate({ ...s, workers: 2 }, [action, action], false)
}
