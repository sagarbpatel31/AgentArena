import { v } from 'convex/values'
import { env, internalMutation, internalQuery } from './_generated/server'

// Only the deploy CLI can request an upload or promote it to the public site.
export const prepare = internalMutation({
  args: {},
  handler: async (ctx) => ({
    cloud: env.CONVEX_CLOUD_URL,
    site: env.CONVEX_SITE_URL,
    upload: await ctx.storage.generateUploadUrl(),
  }),
})

export const activate = internalMutation({
  args: { id: v.id('_storage') },
  handler: async (ctx, { id }) => {
    const meta = await ctx.db.system.get('_storage', id)
    if (
      !meta ||
      meta.contentType !== 'text/html' ||
      !meta.size ||
      meta.size > 1_000_000
    )
      throw Error('Invalid site bundle')
    const existing = await ctx.db.query('site').unique()
    if (!existing) await ctx.db.insert('site', { id })
    else if (existing.id !== id) {
      await ctx.db.patch('site', existing._id, { id })
      await ctx.storage.delete(existing.id)
    }
  },
})

export const current = internalQuery({
  args: {},
  handler: async (ctx) => (await ctx.db.query('site').unique())?.id ?? null,
})
