import { v } from 'convex/values'
import { internalMutation, mutation, query } from './_generated/server'
import { internal } from './_generated/api'
import { reserveRoom } from './quota'
import { faultCount, validPolicy } from '../../src/breaker'
import { arenaScore } from '../../src/arenaScore'

const id = v.id('arenas')
const control = v.string()
const ttl = 30 * 60 * 1000
export const create = mutation({
  args: { control, rule: v.string() },
  handler: async (ctx, { control, rule }) => {
    if (
      !validPolicy(rule) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        control,
      )
    )
      throw Error('Invalid arena')
    await reserveRoom(ctx)
    const room = await ctx.db.insert('arenas', {
      rule,
      control,
      rounds: [],
      expires: Date.now() + ttl,
    })
    await ctx.scheduler.runAfter(ttl, internal.arenas.expire, { id: room })
    return room
  },
})
// One transactional append per challenge. A racing second click is a no-op.
export const inject = mutation({
  args: { id, index: v.number() },
  handler: async (ctx, { id, index }) => {
    if (!Number.isInteger(index) || index < 0 || index >= faultCount)
      throw Error('Invalid challenge')
    const room = await ctx.db.get('arenas', id)
    if (!room || room.expires <= Date.now()) throw Error('Arena closed')
    if (room.rounds.includes(index)) return false
    await ctx.db.patch('arenas', id, { rounds: [...room.rounds, index] })
    return true
  },
})
export const watch = query({
  args: { id },
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get('arenas', id)
    return room ? arenaScore(room.rule, room.rounds) : null
  },
})
export const stop = mutation({
  args: { id, control },
  handler: async (ctx, { id, control }) => {
    const room = await ctx.db.get('arenas', id)
    if (!room) return
    if (room.control !== control) throw Error('Invalid host')
    await ctx.db.delete('arenas', id)
  },
})
export const expire = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get('arenas', id)) await ctx.db.delete('arenas', id)
  },
})
