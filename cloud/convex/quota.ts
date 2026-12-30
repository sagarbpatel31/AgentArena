import type { MutationCtx } from './_generated/server'

// One shared creation budget for the anonymous demo. Stopping a room cannot
// refund a slot because its expiry task is still scheduled.
export async function reserveRoom(ctx: MutationCtx) {
  const current = await ctx.db.query('roomBudget').unique()
  const minute = Math.floor(Date.now() / 60000)
  if (!current) return ctx.db.insert('roomBudget', { minute, used: 1 })
  const used = current.minute === minute ? current.used + 1 : 1
  if (used > 30) throw Error('Room limit reached. Try again next minute.')
  await ctx.db.patch('roomBudget', current._id, { minute, used })
}
