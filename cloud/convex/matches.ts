import { reserveRoom } from './quota'
import { v } from 'convex/values'
import { mutation, query, internalMutation } from './_generated/server'
import { internal } from './_generated/api'
import { move } from './schema'
import type { Doc, Id } from './_generated/dataModel'
import type { MutationCtx } from './_generated/server'
import { replayCode, score } from '../../src/duel'

const id = v.id('matches')
const control = v.string()
const ttl = 3600000
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const capacity = 64
async function active(ctx: MutationCtx, id: Id<'matches'>, control?: string) {
  const room = await ctx.db.get('matches', id)
  if (
    !room ||
    room.expires <= Date.now() ||
    (control !== undefined && room.control !== control)
  )
    throw Error('Match unavailable')
  return room
}

function poll(room: Doc<'matches'>) {
  const ballots = room.ballots ?? []
  const stale = ballots.filter((b) => b.stale).length
  return { stale, fresh: ballots.length - stale, locked: room.locked ?? null }
}

export const vote = mutation({
  args: { id, token: v.string(), stale: v.boolean() },
  handler: async (ctx, { id, token, stale }) => {
    const room = await active(ctx, id)
    if (room.moves.length !== 1 || room.locked !== undefined)
      throw Error('Poll closed')
    if (!uuid.test(token)) throw Error('Invalid ballot')
    const ballots = room.ballots ?? []
    const previous = ballots.find((b) => b.token === token)
    if (previous) previous.stale = stale
    else {
      if (ballots.length >= capacity) throw Error('Poll full')
      ballots.push({ token, stale })
    }
    await ctx.db.patch('matches', id, { ballots })
  },
})

// Freeze the majority before inference. A failed or cancelled model call may
// retry the same branch, even if the host changes the fallback in another tab.
export const lock = mutation({
  args: { id, control, fallback: v.boolean() },
  handler: async (ctx, { id, control, fallback }) => {
    const room = await active(ctx, id, control)
    if (room.moves.length !== 1) throw Error('Poll closed')
    if (room.locked !== undefined) return room.locked
    const { stale, fresh } = poll(room)
    const locked = stale === fresh ? fallback : stale > fresh
    await ctx.db.patch('matches', id, { locked })
    return locked
  },
})

export const create = mutation({
  args: { control, recorded: v.boolean(), moves: v.array(move) },
  handler: async (ctx, { control, recorded, moves }) => {
    if (!uuid.test(control)) throw Error('Invalid control')
    score(moves)
    await reserveRoom(ctx)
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
    const room = await active(ctx, id, control)
    const moves = [...room.moves, move]
    score(moves)
    if (moves.length === 2 && room.locked !== (move.round === 'stale'))
      throw Error('Lock the matching quote first')
    await ctx.db.patch('matches', id, { moves })
  },
})
export const watch = query({
  args: { id },
  handler: async (ctx, { id }) => {
    const room = await ctx.db.get('matches', id)
    if (!room) return null
    const { moves, recorded } = room
    return {
      moves,
      recorded,
      poll: poll(room),
      raw: score(moves),
      guarded: score(moves, true),
    }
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

// A published path is a public example, not proof of model identity.
// Deduplicate within each source and update its totals in one transaction.
export const publish = mutation({
  args: { id, control },
  handler: async (ctx, { id, control }) => {
    const { moves, recorded } = await active(ctx, id, control)
    const code = replayCode(moves)
    const existing = await ctx.db
      .query('replays')
      .withIndex('by_source_code', (q) =>
        q.eq('recorded', recorded).eq('code', code),
      )
      .unique()
    if (existing) return code
    const totals = await ctx.db
      .query('standings')
      .withIndex('by_source', (q) => q.eq('recorded', recorded))
      .unique()
    const raw = score(moves)
    const guarded = score(moves, true)
    const next = {
      recorded,
      count: (totals?.count ?? 0) + 1,
      wins: raw.rows.map(
        (_, i) => (totals?.wins[i] ?? 0) + Number(raw.leader === i),
      ),
      correct: raw.rows.map((r, i) => (totals?.correct[i] ?? 0) + r.valid),
      guarded: guarded.rows.map((r, i) => (totals?.guarded[i] ?? 0) + r.valid),
    }
    await ctx.db.insert('replays', { recorded, code })
    if (totals) await ctx.db.replace('standings', totals._id, next)
    else await ctx.db.insert('standings', next)
    return code
  },
})

export const rankings = query({
  args: { recorded: v.boolean() },
  handler: async (ctx, { recorded }) => {
    const totals = await ctx.db
      .query('standings')
      .withIndex('by_source', (q) => q.eq('recorded', recorded))
      .unique()
    if (!totals) return null
    const recent = await ctx.db
      .query('replays')
      .withIndex('by_source', (q) => q.eq('recorded', recorded))
      .order('desc')
      .take(5)
    const { count, wins, correct, guarded } = totals
    return { count, wins, correct, guarded, recent: recent.map((r) => r.code) }
  },
})
