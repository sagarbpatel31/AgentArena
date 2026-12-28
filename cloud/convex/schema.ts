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
export default defineSchema({
  benchmarks: defineTable({
    scenario: v.string(),
    baseline: metrics,
    recovery: metrics,
  }).index('by_scenario', ['scenario']),
})
