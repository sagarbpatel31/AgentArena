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
export default defineSchema({
  matches: defineTable({
    control: v.string(),
    expires: v.number(),
    moves: v.array(move),
    recorded: v.boolean(),
  }),
  rooms: defineTable({
    state: snapshot,
    control: v.string(),
    expires: v.number(),
  }),
  benchmarks: defineTable({
    scenario: v.string(),
    baseline: metrics,
    recovery: metrics,
  }).index('by_scenario', ['scenario']),
})
