import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// Get active matches for spectating
export const getActiveMatches = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("matches")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(10);
  },
});

// Get match by ID
export const getMatch = query({
  args: { matchId: v.id("matches") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.matchId);
  },
});

// Get match state (real-time game data)
export const getMatchState = query({
  args: { matchId: v.id("matches") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("matchState")
      .withIndex("by_match", (q) => q.eq("matchId", args.matchId))
      .first();
  },
});

// Create a new match (demo version - uses string IDs for bots)
export const createMatch = mutation({
  args: {
    botCount: v.number(),
  },
  handler: async (ctx, args) => {
    // Create match record
    const matchId = await ctx.db.insert("matches", {
      status: "active",
      bots: [], // Will be populated with actual bot IDs in production
      startedAt: Date.now(),
      tick: 0,
      spectators: 0,
    });

    // Initialize match state
    const center = 400;
    const radius = 380;

    // Generate demo bots with string IDs
    const botsState = Array.from({ length: args.botCount }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * (radius - 50);
      return {
        botId: `demo_bot_${i}`, // Demo string ID
        x: center + Math.cos(angle) * dist,
        y: center + Math.sin(angle) * dist,
        health: 100,
        angle: Math.random() * Math.PI * 2,
        alive: true,
        kills: 0,
      };
    });

    await ctx.db.insert("matchState", {
      matchId,
      tick: 0,
      zone: {
        x: center,
        y: center,
        radius,
        targetRadius: radius,
      },
      botsState,
      bullets: [],
    });

    return matchId;
  },
});

// Update match state (called by game server)
export const updateMatchState = mutation({
  args: {
    matchId: v.id("matches"),
    tick: v.number(),
    zone: v.object({
      x: v.number(),
      y: v.number(),
      radius: v.number(),
      targetRadius: v.number(),
    }),
    botsState: v.array(
      v.object({
        botId: v.string(),
        x: v.number(),
        y: v.number(),
        health: v.number(),
        angle: v.number(),
        alive: v.boolean(),
        kills: v.number(),
      })
    ),
    bullets: v.array(
      v.object({
        id: v.string(),
        ownerId: v.string(),
        x: v.number(),
        y: v.number(),
        vx: v.number(),
        vy: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("matchState")
      .withIndex("by_match", (q) => q.eq("matchId", args.matchId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        tick: args.tick,
        zone: args.zone,
        botsState: args.botsState,
        bullets: args.bullets,
      });
    }

    // Update match tick
    await ctx.db.patch(args.matchId, { tick: args.tick });
  },
});

// End match
export const endMatch = mutation({
  args: {
    matchId: v.id("matches"),
    winnerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.matchId, {
      status: "finished",
      endedAt: Date.now(),
    });
  },
});

// Increment spectator count
export const joinSpectate = mutation({
  args: { matchId: v.id("matches") },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (match) {
      await ctx.db.patch(args.matchId, {
        spectators: (match.spectators || 0) + 1,
      });
    }
  },
});

export const leaveSpectate = mutation({
  args: { matchId: v.id("matches") },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (match && match.spectators > 0) {
      await ctx.db.patch(args.matchId, {
        spectators: match.spectators - 1,
      });
    }
  },
});
