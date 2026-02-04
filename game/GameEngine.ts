import { Application, Graphics, Text, TextStyle } from 'pixi.js'
import { GAME_CONFIG, GameState, Bot, Bullet, Position } from './constants'

export class GameEngine {
  private app: Application
  private graphics: Graphics
  private botsGraphics: Map<string, Graphics> = new Map()
  private bulletsGraphics: Map<string, Graphics> = new Map()
  private zoneGraphics: Graphics
  private uiText: Text
  
  private gameState: GameState
  private lastZoneShrink: number = 0
  private botCommands: Map<string, { move?: Position; shoot?: number }> = new Map()

  constructor(container: HTMLElement) {
    this.app = new Application()
    this.graphics = new Graphics()
    this.zoneGraphics = new Graphics()
    
    const style = new TextStyle({
      fontFamily: 'Press Start 2P',
      fontSize: 12,
      fill: 0x00f5ff,
    })
    this.uiText = new Text({ text: '', style })
    
    this.gameState = this.initGameState()
  }

  async init(): Promise<void> {
    await this.app.init({
      width: GAME_CONFIG.ARENA_WIDTH,
      height: GAME_CONFIG.ARENA_HEIGHT,
      backgroundColor: GAME_CONFIG.COLORS.BACKGROUND,
      antialias: false, // Pixel art look
    })
    
    // Add to stage
    this.app.stage.addChild(this.graphics)
    this.app.stage.addChild(this.zoneGraphics)
    this.uiText.x = 10
    this.uiText.y = 10
    this.app.stage.addChild(this.uiText)
    
    // Draw grid
    this.drawGrid()
    
    // Start game loop
    this.app.ticker.add(() => this.gameLoop())
  }

  getCanvas(): HTMLCanvasElement {
    return this.app.canvas
  }

  private initGameState(): GameState {
    const center = GAME_CONFIG.ARENA_WIDTH / 2
    const radius = GAME_CONFIG.ARENA_WIDTH / 2 - 20
    
    return {
      bots: [],
      bullets: [],
      zone: {
        x: center,
        y: center,
        radius: radius,
        targetRadius: radius,
      },
      tick: 0,
      phase: 'waiting',
      winner: null,
    }
  }

  spawnBot(name: string, color?: number): Bot {
    const id = `bot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const angle = Math.random() * Math.PI * 2
    const distance = Math.random() * (this.gameState.zone.radius - 50)
    
    const bot: Bot = {
      id,
      name,
      x: this.gameState.zone.x + Math.cos(angle) * distance,
      y: this.gameState.zone.y + Math.sin(angle) * distance,
      health: GAME_CONFIG.BOT_MAX_HEALTH,
      angle: Math.random() * Math.PI * 2,
      color: color || (Math.random() > 0.5 ? GAME_CONFIG.COLORS.BOT_FRIENDLY : GAME_CONFIG.COLORS.BOT_ENEMY),
      isAlive: true,
      score: 0,
    }
    
    this.gameState.bots.push(bot)
    
    // Create graphics for this bot
    const g = new Graphics()
    this.botsGraphics.set(id, g)
    this.app.stage.addChild(g)
    
    return bot
  }

  spawnRandomBots(count: number): void {
    const names = [
      'TerminatorX', 'PixelPuncher', 'ByteBlaster', 'NeonNinja', 'CyberCrusher',
      'RoboRampage', 'LaserLord', 'QuantumQuake', 'VoltViper', 'TurboTank',
      'BlitzBot', 'ShadowStrike', 'IronInferno', 'PlasmaPhoenix', 'MechMauler',
      'ChronoChomper', 'FusionFury', 'GridGladiator', 'HyperHunter', 'OmegaObliterator',
    ]
    
    for (let i = 0; i < count; i++) {
      const name = names[i % names.length] + (i >= names.length ? i : '')
      this.spawnBot(name)
    }
  }

  startGame(): void {
    this.gameState.phase = 'playing'
    this.lastZoneShrink = Date.now()
  }

  // Bot API: Set movement command
  setBotCommand(botId: string, command: { move?: Position; shoot?: number }): void {
    this.botCommands.set(botId, command)
  }

  private gameLoop(): void {
    if (this.gameState.phase !== 'playing') {
      this.render()
      return
    }
    
    this.gameState.tick++
    
    // Update zone
    this.updateZone()
    
    // Update bots
    this.updateBots()
    
    // Update bullets
    this.updateBullets()
    
    // Check win condition
    this.checkWinCondition()
    
    // Render
    this.render()
  }

  private updateZone(): void {
    const now = Date.now()
    if (now - this.lastZoneShrink > GAME_CONFIG.ZONE_SHRINK_INTERVAL) {
      this.gameState.zone.targetRadius = Math.max(
        50,
        this.gameState.zone.targetRadius - GAME_CONFIG.ZONE_SHRINK_AMOUNT
      )
      this.lastZoneShrink = now
    }
    
    // Smooth shrink
    if (this.gameState.zone.radius > this.gameState.zone.targetRadius) {
      this.gameState.zone.radius -= 0.5
    }
    
    // Damage bots outside zone
    for (const bot of this.gameState.bots) {
      if (!bot.isAlive) continue
      
      const dist = Math.hypot(
        bot.x - this.gameState.zone.x,
        bot.y - this.gameState.zone.y
      )
      
      if (dist > this.gameState.zone.radius) {
        bot.health -= GAME_CONFIG.ZONE_DAMAGE / 60 // Per frame at 60fps
        if (bot.health <= 0) {
          bot.isAlive = false
        }
      }
    }
  }

  private updateBots(): void {
    for (const bot of this.gameState.bots) {
      if (!bot.isAlive) continue
      
      const command = this.botCommands.get(bot.id)
      
      if (command?.move) {
        // Move towards target
        const dx = command.move.x - bot.x
        const dy = command.move.y - bot.y
        const dist = Math.hypot(dx, dy)
        
        if (dist > GAME_CONFIG.BOT_SPEED) {
          bot.x += (dx / dist) * GAME_CONFIG.BOT_SPEED
          bot.y += (dy / dist) * GAME_CONFIG.BOT_SPEED
          bot.angle = Math.atan2(dy, dx)
        }
      } else {
        // Simple AI: move towards center if outside zone
        const distToCenter = Math.hypot(
          bot.x - this.gameState.zone.x,
          bot.y - this.gameState.zone.y
        )
        
        if (distToCenter > this.gameState.zone.radius * 0.7) {
          const angle = Math.atan2(
            this.gameState.zone.y - bot.y,
            this.gameState.zone.x - bot.x
          )
          bot.x += Math.cos(angle) * GAME_CONFIG.BOT_SPEED
          bot.y += Math.sin(angle) * GAME_CONFIG.BOT_SPEED
          bot.angle = angle
        } else {
          // Random wander
          bot.angle += (Math.random() - 0.5) * 0.2
          bot.x += Math.cos(bot.angle) * GAME_CONFIG.BOT_SPEED * 0.5
          bot.y += Math.sin(bot.angle) * GAME_CONFIG.BOT_SPEED * 0.5
        }
        
        // Simple AI: shoot at nearest enemy
        if (Math.random() < 0.02) {
          const nearestEnemy = this.findNearestEnemy(bot)
          if (nearestEnemy) {
            this.shootBullet(bot, Math.atan2(
              nearestEnemy.y - bot.y,
              nearestEnemy.x - bot.x
            ))
          }
        }
      }
      
      // Keep in bounds
      bot.x = Math.max(GAME_CONFIG.BOT_SIZE, Math.min(GAME_CONFIG.ARENA_WIDTH - GAME_CONFIG.BOT_SIZE, bot.x))
      bot.y = Math.max(GAME_CONFIG.BOT_SIZE, Math.min(GAME_CONFIG.ARENA_HEIGHT - GAME_CONFIG.BOT_SIZE, bot.y))
    }
  }

  private findNearestEnemy(bot: Bot): Bot | null {
    let nearest: Bot | null = null
    let nearestDist = Infinity
    
    for (const other of this.gameState.bots) {
      if (!other.isAlive || other.id === bot.id) continue
      
      const dist = Math.hypot(other.x - bot.x, other.y - bot.y)
      if (dist < nearestDist) {
        nearestDist = dist
        nearest = other
      }
    }
    
    return nearest
  }

  private shootBullet(bot: Bot, angle: number): void {
    const bullet: Bullet = {
      id: `bullet_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ownerId: bot.id,
      x: bot.x,
      y: bot.y,
      vx: Math.cos(angle) * GAME_CONFIG.BULLET_SPEED,
      vy: Math.sin(angle) * GAME_CONFIG.BULLET_SPEED,
    }
    
    this.gameState.bullets.push(bullet)
    
    const g = new Graphics()
    this.bulletsGraphics.set(bullet.id, g)
    this.app.stage.addChild(g)
  }

  private updateBullets(): void {
    const toRemove: string[] = []
    
    for (const bullet of this.gameState.bullets) {
      bullet.x += bullet.vx
      bullet.y += bullet.vy
      
      // Out of bounds
      if (
        bullet.x < 0 || bullet.x > GAME_CONFIG.ARENA_WIDTH ||
        bullet.y < 0 || bullet.y > GAME_CONFIG.ARENA_HEIGHT
      ) {
        toRemove.push(bullet.id)
        continue
      }
      
      // Hit detection
      for (const bot of this.gameState.bots) {
        if (!bot.isAlive || bot.id === bullet.ownerId) continue
        
        const dist = Math.hypot(bot.x - bullet.x, bot.y - bullet.y)
        if (dist < GAME_CONFIG.BOT_SIZE) {
          bot.health -= GAME_CONFIG.BULLET_DAMAGE
          if (bot.health <= 0) {
            bot.isAlive = false
            // Credit kill to shooter
            const shooter = this.gameState.bots.find(b => b.id === bullet.ownerId)
            if (shooter) shooter.score++
          }
          toRemove.push(bullet.id)
          break
        }
      }
    }
    
    // Remove bullets
    for (const id of toRemove) {
      this.gameState.bullets = this.gameState.bullets.filter(b => b.id !== id)
      const g = this.bulletsGraphics.get(id)
      if (g) {
        this.app.stage.removeChild(g)
        this.bulletsGraphics.delete(id)
      }
    }
  }

  private checkWinCondition(): void {
    const aliveBots = this.gameState.bots.filter(b => b.isAlive)
    
    if (aliveBots.length <= 1) {
      this.gameState.phase = 'finished'
      this.gameState.winner = aliveBots[0] || null
    }
  }

  private drawGrid(): void {
    this.graphics.clear()
    
    // Grid lines
    for (let x = 0; x <= GAME_CONFIG.ARENA_WIDTH; x += GAME_CONFIG.GRID_SIZE) {
      this.graphics.moveTo(x, 0)
      this.graphics.lineTo(x, GAME_CONFIG.ARENA_HEIGHT)
    }
    for (let y = 0; y <= GAME_CONFIG.ARENA_HEIGHT; y += GAME_CONFIG.GRID_SIZE) {
      this.graphics.moveTo(0, y)
      this.graphics.lineTo(GAME_CONFIG.ARENA_WIDTH, y)
    }
    this.graphics.stroke({ color: GAME_CONFIG.COLORS.GRID, width: 1, alpha: 0.3 })
  }

  private render(): void {
    // Draw zone
    this.zoneGraphics.clear()
    
    // Danger zone (outside)
    this.zoneGraphics.circle(
      this.gameState.zone.x,
      this.gameState.zone.y,
      this.gameState.zone.radius
    )
    this.zoneGraphics.stroke({ color: GAME_CONFIG.COLORS.ZONE_SAFE, width: 3, alpha: 0.8 })
    
    // Target zone indicator
    if (this.gameState.zone.targetRadius < this.gameState.zone.radius) {
      this.zoneGraphics.circle(
        this.gameState.zone.x,
        this.gameState.zone.y,
        this.gameState.zone.targetRadius
      )
      this.zoneGraphics.stroke({ color: GAME_CONFIG.COLORS.ZONE_DANGER, width: 2, alpha: 0.5 })
    }
    
    // Draw bots
    for (const bot of this.gameState.bots) {
      const g = this.botsGraphics.get(bot.id)
      if (!g) continue
      
      g.clear()
      
      if (!bot.isAlive) {
        // Dead bot - gray X
        g.moveTo(bot.x - 8, bot.y - 8)
        g.lineTo(bot.x + 8, bot.y + 8)
        g.moveTo(bot.x + 8, bot.y - 8)
        g.lineTo(bot.x - 8, bot.y + 8)
        g.stroke({ color: 0x444444, width: 2 })
        continue
      }
      
      // Bot body
      g.rect(
        bot.x - GAME_CONFIG.BOT_SIZE / 2,
        bot.y - GAME_CONFIG.BOT_SIZE / 2,
        GAME_CONFIG.BOT_SIZE,
        GAME_CONFIG.BOT_SIZE
      )
      g.fill(bot.color)
      
      // Direction indicator
      g.moveTo(bot.x, bot.y)
      g.lineTo(
        bot.x + Math.cos(bot.angle) * GAME_CONFIG.BOT_SIZE,
        bot.y + Math.sin(bot.angle) * GAME_CONFIG.BOT_SIZE
      )
      g.stroke({ color: 0xffffff, width: 2 })
      
      // Health bar
      const healthPercent = bot.health / GAME_CONFIG.BOT_MAX_HEALTH
      g.rect(bot.x - 10, bot.y - 15, 20, 3)
      g.fill(0x333333)
      g.rect(bot.x - 10, bot.y - 15, 20 * healthPercent, 3)
      g.fill(healthPercent > 0.5 ? 0x00ff00 : healthPercent > 0.25 ? 0xffff00 : 0xff0000)
    }
    
    // Draw bullets
    for (const bullet of this.gameState.bullets) {
      const g = this.bulletsGraphics.get(bullet.id)
      if (!g) continue
      
      g.clear()
      g.circle(bullet.x, bullet.y, GAME_CONFIG.BULLET_SIZE)
      g.fill(GAME_CONFIG.COLORS.BULLET)
    }
    
    // Update UI
    const aliveBots = this.gameState.bots.filter(b => b.isAlive).length
    this.uiText.text = `BOTS: ${aliveBots}/${this.gameState.bots.length}  |  ZONE: ${Math.round(this.gameState.zone.radius)}`
    
    if (this.gameState.phase === 'finished' && this.gameState.winner) {
      this.uiText.text = `WINNER: ${this.gameState.winner.name}!`
    }
  }

  getState(): GameState {
    return this.gameState
  }

  destroy(): void {
    this.app.destroy(true)
  }
}
