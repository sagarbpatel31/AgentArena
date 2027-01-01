import { v } from 'convex/values'
import {
  mutation,
  internalMutation,
  query,
  type MutationCtx,
} from './_generated/server'
import { internal } from './_generated/api'
import { battleDeck, battleAction } from './schema'
import { reserveRoom } from './quota'
import { scoreBattle, validateDeck, policy, type Deck } from '../../src/battle'
import { recordedGame } from '../../src/battlePacks'
import { players } from '../../src/duel'

const id = v.id('battles')
const control = v.string()
const ttl = 30 * 60 * 1000
const delay = 1750
const operator = v.union(
  v.literal('Retry bot'),
  v.literal('Receipt checker'),
  v.literal('Reconciler'),
)
async function open(
  ctx: MutationCtx,
  control: string,
  deck: Deck,
  mode: 'policy' | 'models',
  names: string[],
) {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      control,
    )
  )
    throw Error('Invalid control')
  validateDeck(deck)
  await reserveRoom(ctx)
  const room = await ctx.db.insert('battles', {
    control,
    expires: Date.now() + ttl,
    deck,
    mode,
    names,
    moves: [],
  })
  await ctx.scheduler.runAfter(ttl, internal.battles.expire, { id: room })
  return room
}
// Anyone can request a policy match, but only scheduled server steps can play it.
export const create = mutation({
  args: {
    control,
    workload: v.union(v.literal('refunds'), v.literal('inventory')),
    left: operator,
    right: operator,
  },
  handler: async (ctx, { control, workload, left, right }) => {
    if (left === right) throw Error('Pick two different policies')
    const room = await open(
      ctx,
      control,
      recordedGame(workload).deck,
      'policy',
      [left, right],
    )
    await ctx.scheduler.runAfter(delay, internal.battles.tick, {
      id: room,
      index: 0,
    })
    return room
  },
})
export const tick = internalMutation({
  args: { id, index: v.number() },
  handler: async (ctx, { id, index }) => {
    const row = await ctx.db.get('battles', id)
    if (
      !row ||
      row.mode !== 'policy' ||
      row.expires <= Date.now() ||
      index !== row.moves.length ||
      index >= row.deck.trials.length
    )
      return
    const pair = row.names.map((name) => policy(name, row.deck.trials[index]))
    await ctx.db.patch('battles', id, { moves: [...row.moves, pair] })
    if (index + 1 < row.deck.trials.length)
      await ctx.scheduler.runAfter(delay, internal.battles.tick, {
        id,
        index: index + 1,
      })
  },
})
// An operator process owns model generation. Browsers cannot submit model decisions.
export const begin = internalMutation({
  args: { control, deck: battleDeck },
  handler: (ctx, { control, deck }) =>
    open(ctx, control, deck, 'models', [...players]),
})
export const append = internalMutation({
  args: { id, control, index: v.number(), pair: v.array(battleAction) },
  handler: async (ctx, { id, control, index, pair }) => {
    const room = await ctx.db.get('battles', id)
    if (
      !room ||
      room.mode !== 'models' ||
      room.control !== control ||
      room.expires <= Date.now() ||
      index !== room.moves.length ||
      index >= room.deck.trials.length ||
      pair.length !== 2
    )
      throw Error('Invalid model round')
    await ctx.db.patch('battles', id, { moves: [...room.moves, pair] })
  },
})
export const watch = query({
  args: { id },
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get('battles', id)
    if (!room) return null
    const { deck, names, moves, mode } = room
    const game = { deck, names, moves }
    return { ...game, mode, score: scoreBattle(game) }
  },
})
export const stop = mutation({
  args: { id, control },
  handler: async (ctx, { id, control }) => {
    const room = await ctx.db.get('battles', id)
    if (!room) return
    if (room.control !== control) throw Error('Invalid control')
    await ctx.db.delete('battles', id)
  },
})
export const expire = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get('battles', id)) await ctx.db.delete('battles', id)
  },
})
