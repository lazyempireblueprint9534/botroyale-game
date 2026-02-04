// Game constants
export const GAME_CONFIG = {
  // Arena
  ARENA_WIDTH: 800,
  ARENA_HEIGHT: 800,
  GRID_SIZE: 20,
  
  // Zone
  ZONE_SHRINK_INTERVAL: 5000, // ms between shrinks
  ZONE_SHRINK_AMOUNT: 20, // pixels per shrink
  ZONE_DAMAGE: 5, // damage per second outside zone
  
  // Bots
  MAX_BOTS: 100,
  BOT_SIZE: 16,
  BOT_SPEED: 2,
  BOT_MAX_HEALTH: 100,
  
  // Combat
  BULLET_SPEED: 8,
  BULLET_DAMAGE: 15,
  BULLET_SIZE: 4,
  FIRE_COOLDOWN: 500, // ms
  
  // Colors
  COLORS: {
    BACKGROUND: 0x0a0a1a,
    GRID: 0x1a1a2a,
    ZONE_SAFE: 0x00f5ff,
    ZONE_DANGER: 0xff0000,
    BOT_FRIENDLY: 0x00f5ff,
    BOT_ENEMY: 0xff00ff,
    BULLET: 0xffd700,
  },
}

export type Position = {
  x: number
  y: number
}

export type Bot = {
  id: string
  name: string
  x: number
  y: number
  health: number
  angle: number
  color: number
  isAlive: boolean
  score: number
}

export type Bullet = {
  id: string
  ownerId: string
  x: number
  y: number
  vx: number
  vy: number
}

export type GameState = {
  bots: Bot[]
  bullets: Bullet[]
  zone: {
    x: number
    y: number
    radius: number
    targetRadius: number
  }
  tick: number
  phase: 'waiting' | 'playing' | 'finished'
  winner: Bot | null
}
