import { mutationGeneric } from 'convex/server'
import { v } from 'convex/values'
import { benchmark } from '../../src/engine'

// No client scores, identifying data, or arbitrary traces. Store at most
// sixteen paired results per simulation version, even with concurrent requests.
export const verify = mutationGeneric({
  args: { scenario: v.optional(v.union(v.literal('airline'),v.literal('refunds'))), timeout: v.boolean(), stale: v.boolean(), crash: v.boolean() },
  handler: async (ctx, args) => {
    const scenario =
      (args.scenario??'airline')+'-v2-' + [+args.timeout, +args.stale, +args.crash].join('')
    const prior = await ctx.db
      .query('benchmarks')
      .withIndex('by_scenario', (q) => q.eq('scenario', scenario))
      .unique()
    if (prior) return { baseline: prior.baseline, recovery: prior.recovery }
    const pair = benchmark(args)
    await ctx.db.insert('benchmarks', { scenario, ...pair })
    return pair
  },
})
