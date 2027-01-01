import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { resolveWorkflow, isStock } from '../../src/workflows'

// The only network inputs are a three-rule agent or a bounded decision plan.
// No arbitrary code, customer ledger, model credential, label or client score.
export const test = query({
  args: { input: v.string() },
  handler: (_, { input }) => resolveWorkflow(input),
})
export const publish = mutation({
  args: { input: v.string() },
  handler: async (ctx, { input }) => {
    const { code, result } = resolveWorkflow(input)
    const prior = await ctx.db
      .query('profiles')
      .withIndex('by_code', (q) => q.eq('code', code))
      .unique()
    if (prior) return prior._id
    const budget = await ctx.db.query('profileBudget').unique()
    const minute = Math.floor(Date.now() / 60000)
    const used = budget?.minute === minute ? budget.used + 1 : 1
    const total = (budget?.total ?? 0) + 1
    if (used > 20 || total > 5000) throw Error('Public demo capacity reached')
    if (budget)
      await ctx.db.patch('profileBudget', budget._id, { minute, used, total })
    else await ctx.db.insert('profileBudget', { minute, used, total })
    return await ctx.db.insert('profiles', {
      code,
      passed: result.passed,
      ...(isStock(code) ? { inventory: true as const } : {}),
    })
  },
})
export const read = query({
  args: { id: v.id('profiles') },
  handler: async (ctx, { id }) => {
    const profile = await ctx.db.get('profiles', id)
    return profile
      ? { saved: profile._creationTime, report: resolveWorkflow(profile.code) }
      : null
  },
})
export const board = query({
  args: { inventory: v.optional(v.literal(true)) },
  handler: async (ctx, { inventory }) =>
    (
      await ctx.db
        .query('profiles')
        .withIndex('by_workflow_passed', (q) => q.eq('inventory', inventory))
        .order('desc')
        .take(10)
    ).map((r) => ({ id: r._id, passed: r.passed, saved: r._creationTime })),
})
