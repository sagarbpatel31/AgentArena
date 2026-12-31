import { mutation, query } from './_generated/server'
import { stressScore } from '../../src/stress'
import { v } from 'convex/values'
import { benchmark } from '../../src/engine'

// No client scores, identifying data, or arbitrary traces. Store at most
// sixteen paired results per simulation version, even with concurrent requests.
export const verify = mutation({
  args: {
    scenario: v.optional(v.union(v.literal('airline'), v.literal('refunds'))),
    timeout: v.boolean(),
    stale: v.boolean(),
    crash: v.boolean(),
  },
  handler: async (ctx, args) => {
    const scenario =
      (args.scenario ?? 'airline') +
      '-v2-' +
      [+args.timeout, +args.stale, +args.crash].join('')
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

// 81 decision paths × 8 guard sets. Repeated saves return the original
// timestamp. The versioned code is the only input accepted from the browser.
export const saveStress = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const score = stressScore(code)
    const previous = await ctx.db
      .query('stressRuns')
      .withIndex('by_code', (q) => q.eq('code', code))
      .unique()
    if (!previous) await ctx.db.insert('stressRuns', { code, ...score })
    return score
  },
})

export const recentStress = query({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query('stressRuns').order('desc').take(8)).map(
      ({ _creationTime, code, passed, correct, worst, missing }) => ({
        saved: _creationTime,
        code,
        passed,
        correct,
        worst,
        missing,
      }),
    ),
})
