import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

const metrics = v.object({
  valid: v.number(),
  missing: v.optional(v.number()),
  excess: v.optional(v.number()),
  duplicates: v.number(),
  faults: v.number(),
  retries: v.number(),
  duration: v.number(),
})
export const snapshot = v.object({
  config: v.object({
    scenario: v.union(v.literal('airline'), v.literal('refunds')),
    timeout: v.boolean(),
    stale: v.boolean(),
    crash: v.boolean(),
    recovery: v.boolean(),
  }),
  index: v.number(),
  playing: v.boolean(),
})
export const move = v.object({
  round: v.union(
    v.literal('timeout'),
    v.literal('stale'),
    v.literal('fresh'),
    v.literal('final'),
  ),
  decisions: v.array(
    v.union(
      v.literal('new'),
      v.literal('check'),
      v.literal('reuse'),
      v.literal('cached'),
      v.literal('verify'),
      v.literal('skip'),
    ),
  ),
})
export const battleDeck = v.object({
  workload: v.union(v.literal('refunds'), v.literal('inventory')),
  trials: v.array(
    v.object({
      units: v.number(),
      cached: v.number(),
      wrong: v.boolean(),
      receipt: v.union(
        v.literal('none'),
        v.literal('lost'),
        v.literal('dropped'),
      ),
    }),
  ),
})
export const battleAction = v.union(
  v.literal('send'),
  v.literal('lookup'),
  v.literal('verify'),
  v.literal('reconcile'),
  v.literal('skip'),
)
export default defineSchema({
  arenas: defineTable({
    control: v.string(),
    expires: v.number(),
    rule: v.string(),
    rounds: v.array(v.number()),
  }),
  profiles: defineTable({
    inventory: v.optional(v.literal(true)),
    code: v.string(),
    passed: v.number(),
  })
    .index('by_code', ['code'])
    .index('by_passed', ['passed'])
    .index('by_workflow_passed', ['inventory', 'passed']),
  profileBudget: defineTable({
    minute: v.number(),
    used: v.number(),
    total: v.number(),
  }),
  battles: defineTable({
    control: v.string(),
    expires: v.number(),
    deck: battleDeck,
    mode: v.union(v.literal('policy'), v.literal('models')),
    names: v.array(v.string()),
    moves: v.array(v.array(battleAction)),
  }),
  roomBudget: defineTable({ minute: v.number(), used: v.number() }),
  site: defineTable({ id: v.id('_storage') }),
  broadcast: defineTable({
    active: v.optional(v.id('matches')),
    latest: v.optional(
      v.object({
        code: v.string(),
        started: v.number(),
        finished: v.number(),
        stale: v.number(),
        fresh: v.number(),
      }),
    ),
  }),
  matches: defineTable({
    onAir: v.optional(v.boolean()),
    pollEndsAt: v.optional(v.number()),
    control: v.string(),
    expires: v.number(),
    moves: v.array(move),
    recorded: v.boolean(),
    ballots: v.optional(
      v.array(v.object({ token: v.string(), stale: v.boolean() })),
    ),
    locked: v.optional(v.boolean()),
  }),
  replays: defineTable({
    recorded: v.boolean(),
    code: v.string(),
  })
    .index('by_source_code', ['recorded', 'code'])
    .index('by_source', ['recorded']),
  standings: defineTable({
    recorded: v.boolean(),
    count: v.number(),
    wins: v.array(v.number()),
    correct: v.array(v.number()),
    guarded: v.array(v.number()),
  }).index('by_source', ['recorded']),
  rooms: defineTable({
    state: snapshot,
    control: v.string(),
    expires: v.number(),
  }),
  stressRuns: defineTable({
    code: v.string(),
    passed: v.number(),
    correct: v.number(),
    worst: v.number(),
    missing: v.number(),
  }).index('by_code', ['code']),
  benchmarks: defineTable({
    scenario: v.string(),
    baseline: metrics,
    recovery: metrics,
  }).index('by_scenario', ['scenario']),
})
