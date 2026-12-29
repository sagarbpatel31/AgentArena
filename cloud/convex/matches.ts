import { v } from 'convex/values'
import { mutation, query, internalMutation } from './_generated/server'
import { internal } from './_generated/api'
import { move } from './schema'
import { score } from '../../src/duel'

const id = v.id('matches')
const control = v.string()
const ttl = 3600000

export const create = mutation({
  args: { control, recorded: v.boolean(), moves: v.array(move) },
  handler: async (ctx, { control, recorded, moves }) => {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        control,
      )
    )
      throw Error('Invalid control')
    score(moves)
    const id = await ctx.db.insert('matches', {
      control,
      recorded,
      moves,
      expires: Date.now() + ttl,
    })
    await ctx.scheduler.runAfter(ttl, internal.matches.expire, { id })
    return id
  },
})
export const append = mutation({
  args: { id, control, move },
  handler: async (ctx, { id, control, move }) => {
    const room = await ctx.db.get('matches', id)
    if (!room || room.control !== control || room.expires <= Date.now())
      throw Error('Match unavailable')
    const moves = [...room.moves, move]
    score(moves)
    await ctx.db.patch('matches', id, { moves })
  },
})
export const watch = query({
  args: { id },
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get('matches', id)
    if (!room) return null
    const { moves, recorded } = room
    return { moves, recorded, raw: score(moves), guarded: score(moves, true) }
  },
})
export const stop = mutation({
  args: { id, control },
  handler: async (ctx, { id, control }) => {
    const room = await ctx.db.get('matches', id)
    if (!room) return
    if (room.control !== control) throw Error('Match unavailable')
    await ctx.db.delete('matches', id)
  },
})
export const expire = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get('matches', id)) await ctx.db.delete('matches', id)
  },
})
