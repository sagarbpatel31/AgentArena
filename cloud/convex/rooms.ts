import { reserveRoom } from './quota'
import { v } from 'convex/values'
import { internalMutation, mutation, query } from './_generated/server'
import { internal } from './_generated/api'
import { snapshot } from './schema'
import { simulate, audit } from '../../src/engine'

const id = v.id('rooms')
const control = v.string()
const ttl = 60 * 60 * 1000

// Only scenario settings and a discrete event cursor cross the network.
// The server derives every displayed value from the experiment definition.
export const create = mutation({
  args: { control, state: snapshot },
  handler: async (ctx, { control, state }) => {
    if (!/^[a-f0-9-]{36}$/.test(control)) throw Error('Invalid host key')
    validate(state)
    await reserveRoom(ctx)
    const room = await ctx.db.insert('rooms', {
      control,
      state,
      expires: Date.now() + ttl,
    })
    await ctx.scheduler.runAfter(ttl, internal.rooms.expire, { id: room })
    return room
  },
})
function validate(state: {
  index: number
  config: Parameters<typeof simulate>[0]
}) {
  if (
    !Number.isInteger(state.index) ||
    state.index < 1 ||
    state.index >= simulate(state.config).length
  )
    throw Error('Invalid event')
}
export const publish = mutation({
  args: { id, control, state: snapshot },
  handler: async (ctx, { id, control, state }) => {
    const room = await ctx.db.get('rooms', id)
    if (!room || room.control !== control || room.expires <= Date.now())
      throw Error('Room unavailable')
    validate(state)
    await ctx.db.patch('rooms', id, { state })
  },
})
export const stop = mutation({
  args: { id, control },
  handler: async (ctx, { id, control }) => {
    const room = await ctx.db.get('rooms', id)
    if (!room) return
    if (room.control !== control) throw Error('Room unavailable')
    await ctx.db.delete('rooms', id)
  },
})
export const expire = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get('rooms', id)) await ctx.db.delete('rooms', id)
  },
})
export const watch = query({
  args: { id },
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get('rooms', id)
    if (!room) return null
    const { config, index, playing } = room.state
    const frames = simulate(config)
    const frame = frames[index]
    const { valid, duplicates, excess, missing } = audit(
      frame.ledger,
      config.scenario,
    )
    return {
      config,
      index,
      playing,
      frame,
      total: frames.length - 1,
      duration: frames.at(-1)!.at,
      score: { valid, duplicates, excess, missing },
    }
  },
})
