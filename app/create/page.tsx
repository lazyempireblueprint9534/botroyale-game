'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import dynamic from 'next/dynamic'

// Dynamically import Monaco to avoid SSR issues
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

const DEFAULT_BOT_CODE = `// Your bot receives game state and returns commands
// state = { me, enemies, zone, bullets, tick }
// return = { move?: {x, y}, shoot?: angle }

function myBot(state) {
  const { me, enemies, zone, tick } = state;
  
  // Find nearest enemy
  let nearestEnemy = null;
  let nearestDist = Infinity;
  
  for (const enemy of enemies) {
    const dist = Math.hypot(enemy.x - me.x, enemy.y - me.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestEnemy = enemy;
    }
  }
  
  // Default: move toward zone center
  let moveTarget = { x: zone.x, y: zone.y };
  
  // If enemy is close, chase them
  if (nearestEnemy && nearestDist < 150) {
    moveTarget = { x: nearestEnemy.x, y: nearestEnemy.y };
  }
  
  // Shoot at nearest enemy if in range
  let shootAngle = null;
  if (nearestEnemy && nearestDist < 200) {
    shootAngle = Math.atan2(
      nearestEnemy.y - me.y,
      nearestEnemy.x - me.x
    );
  }
  
  return {
    move: moveTarget,
    shoot: shootAngle,
  };
}
`;

interface BotState {
  id: string;
  x: number;
  y: number;
  health: number;
  angle: number;
  isAlive: boolean;
}

interface GameState {
  me: BotState;
  enemies: BotState[];
  zone: { x: number; y: number; radius: number };
  bullets: { x: number; y: number; vx: number; vy: number }[];
  tick: number;
}

export default function CreatePage() {
  const [code, setCode] = useState(DEFAULT_BOT_CODE)
  const [error, setError] = useState<string | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)
  const gameStateRef = useRef<any>(null)

  // Simple preview game state
  const initPreviewGame = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return null

    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    // Initialize game state
    const state = {
      playerBot: {
        id: 'player',
        name: 'YourBot',
        x: 200,
        y: 200,
        health: 100,
        angle: 0,
        color: '#00f5ff',
        isAlive: true,
      },
      enemies: Array.from({ length: 5 }, (_, i) => ({
        id: `enemy_${i}`,
        name: `Enemy${i}`,
        x: 100 + Math.random() * 200,
        y: 100 + Math.random() * 200,
        health: 100,
        angle: Math.random() * Math.PI * 2,
        color: '#ff00ff',
        isAlive: true,
      })),
      bullets: [] as any[],
      zone: { x: 200, y: 200, radius: 180 },
      tick: 0,
    }

    return { ctx, state }
  }, [])

  const runBotCode = useCallback((code: string, state: GameState) => {
    try {
      // Create sandboxed function
      const fn = new Function('state', `
        ${code}
        return myBot(state);
      `)
      
      const result = fn(state)
      return result
    } catch (err: any) {
      setError(err.message)
      return null
    }
  }, [])

  const gameLoop = useCallback(() => {
    const game = gameStateRef.current
    if (!game) return

    const { ctx, state } = game
    const canvas = canvasRef.current!

    // Clear
    ctx.fillStyle = '#0a0a1a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Draw grid
    ctx.strokeStyle = '#1a1a3a'
    ctx.lineWidth = 1
    for (let x = 0; x < canvas.width; x += 20) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, canvas.height)
      ctx.stroke()
    }
    for (let y = 0; y < canvas.height; y += 20) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(canvas.width, y)
      ctx.stroke()
    }

    // Draw zone
    ctx.strokeStyle = '#00f5ff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(state.zone.x, state.zone.y, state.zone.radius, 0, Math.PI * 2)
    ctx.stroke()

    // Shrink zone slowly
    if (state.tick % 60 === 0 && state.zone.radius > 50) {
      state.zone.radius -= 2
    }

    // Build state for user's bot
    const gameState: GameState = {
      me: {
        id: state.playerBot.id,
        x: state.playerBot.x,
        y: state.playerBot.y,
        health: state.playerBot.health,
        angle: state.playerBot.angle,
        isAlive: state.playerBot.isAlive,
      },
      enemies: state.enemies
        .filter((e: any) => e.isAlive)
        .map((e: any) => ({
          id: e.id,
          x: e.x,
          y: e.y,
          health: e.health,
          angle: e.angle,
          isAlive: e.isAlive,
        })),
      zone: state.zone,
      bullets: state.bullets.map((b: any) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy })),
      tick: state.tick,
    }

    // Run user's bot
    if (state.playerBot.isAlive) {
      const command = runBotCode(code, gameState)
      
      if (command) {
        // Apply movement
        if (command.move) {
          const dx = command.move.x - state.playerBot.x
          const dy = command.move.y - state.playerBot.y
          const dist = Math.hypot(dx, dy)
          if (dist > 2) {
            state.playerBot.x += (dx / dist) * 2
            state.playerBot.y += (dy / dist) * 2
            state.playerBot.angle = Math.atan2(dy, dx)
          }
        }
        
        // Apply shooting (throttled)
        if (command.shoot !== null && command.shoot !== undefined && state.tick % 10 === 0) {
          state.bullets.push({
            id: `bullet_${state.tick}`,
            ownerId: 'player',
            x: state.playerBot.x,
            y: state.playerBot.y,
            vx: Math.cos(command.shoot) * 5,
            vy: Math.sin(command.shoot) * 5,
          })
        }
      }
    }

    // Update enemies (simple AI)
    for (const enemy of state.enemies) {
      if (!enemy.isAlive) continue

      // Move toward center
      const dx = state.zone.x - enemy.x
      const dy = state.zone.y - enemy.y
      const dist = Math.hypot(dx, dy)
      if (dist > 50) {
        enemy.x += (dx / dist) * 1
        enemy.y += (dy / dist) * 1
      }

      // Shoot at player occasionally
      if (state.tick % 30 === 0 && state.playerBot.isAlive) {
        const angle = Math.atan2(
          state.playerBot.y - enemy.y,
          state.playerBot.x - enemy.x
        )
        state.bullets.push({
          id: `bullet_e_${state.tick}_${enemy.id}`,
          ownerId: enemy.id,
          x: enemy.x,
          y: enemy.y,
          vx: Math.cos(angle) * 4,
          vy: Math.sin(angle) * 4,
        })
      }
    }

    // Update bullets
    const newBullets: any[] = []
    for (const bullet of state.bullets) {
      bullet.x += bullet.vx
      bullet.y += bullet.vy

      // Out of bounds
      if (bullet.x < 0 || bullet.x > 400 || bullet.y < 0 || bullet.y > 400) continue

      // Hit detection
      let hit = false
      
      // Player hit
      if (bullet.ownerId !== 'player' && state.playerBot.isAlive) {
        const dist = Math.hypot(bullet.x - state.playerBot.x, bullet.y - state.playerBot.y)
        if (dist < 12) {
          state.playerBot.health -= 10
          if (state.playerBot.health <= 0) state.playerBot.isAlive = false
          hit = true
        }
      }

      // Enemy hit
      if (bullet.ownerId === 'player') {
        for (const enemy of state.enemies) {
          if (!enemy.isAlive) continue
          const dist = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y)
          if (dist < 12) {
            enemy.health -= 20
            if (enemy.health <= 0) enemy.isAlive = false
            hit = true
            break
          }
        }
      }

      if (!hit) newBullets.push(bullet)
    }
    state.bullets = newBullets

    // Draw bullets
    ctx.fillStyle = '#ffd700'
    for (const bullet of state.bullets) {
      ctx.beginPath()
      ctx.arc(bullet.x, bullet.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Draw enemies
    for (const enemy of state.enemies) {
      if (!enemy.isAlive) continue
      
      ctx.fillStyle = enemy.color
      ctx.fillRect(enemy.x - 8, enemy.y - 8, 16, 16)
      
      // Health bar
      ctx.fillStyle = '#333'
      ctx.fillRect(enemy.x - 10, enemy.y - 15, 20, 3)
      ctx.fillStyle = enemy.health > 50 ? '#0f0' : '#f00'
      ctx.fillRect(enemy.x - 10, enemy.y - 15, 20 * (enemy.health / 100), 3)
    }

    // Draw player bot
    if (state.playerBot.isAlive) {
      ctx.fillStyle = state.playerBot.color
      ctx.fillRect(state.playerBot.x - 10, state.playerBot.y - 10, 20, 20)
      
      // Direction indicator
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(state.playerBot.x, state.playerBot.y)
      ctx.lineTo(
        state.playerBot.x + Math.cos(state.playerBot.angle) * 15,
        state.playerBot.y + Math.sin(state.playerBot.angle) * 15
      )
      ctx.stroke()
      
      // Health bar
      ctx.fillStyle = '#333'
      ctx.fillRect(state.playerBot.x - 12, state.playerBot.y - 18, 24, 4)
      ctx.fillStyle = state.playerBot.health > 50 ? '#0f0' : '#f00'
      ctx.fillRect(state.playerBot.x - 12, state.playerBot.y - 18, 24 * (state.playerBot.health / 100), 4)
    }

    // Draw UI
    ctx.fillStyle = '#00f5ff'
    ctx.font = '12px monospace'
    const aliveEnemies = state.enemies.filter((e: any) => e.isAlive).length
    ctx.fillText(`ENEMIES: ${aliveEnemies}/5`, 10, 20)
    ctx.fillText(`HEALTH: ${state.playerBot.health}`, 10, 35)
    ctx.fillText(`TICK: ${state.tick}`, 10, 50)

    // Check win/lose
    if (!state.playerBot.isAlive) {
      ctx.fillStyle = '#ff0000'
      ctx.font = '24px monospace'
      ctx.fillText('DEFEATED', 140, 200)
    } else if (aliveEnemies === 0) {
      ctx.fillStyle = '#00ff00'
      ctx.font = '24px monospace'
      ctx.fillText('VICTORY!', 150, 200)
    }

    state.tick++
    animationRef.current = requestAnimationFrame(gameLoop)
  }, [code, runBotCode])

  const handleRun = () => {
    setError(null)
    setLogs([])
    
    // Stop existing game
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
    }

    // Initialize new game
    const game = initPreviewGame()
    if (!game) return

    gameStateRef.current = game
    setIsRunning(true)
    gameLoop()
  }

  const handleStop = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }
    setIsRunning(false)
  }

  const handleReset = () => {
    handleStop()
    const game = initPreviewGame()
    if (game) {
      const { ctx, state } = game
      const canvas = canvasRef.current!
      
      // Draw initial state
      ctx.fillStyle = '#0a0a1a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      ctx.fillStyle = '#00f5ff'
      ctx.font = '16px monospace'
      ctx.fillText('Click RUN to test your bot', 100, 200)
    }
  }

  useEffect(() => {
    handleReset()
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [])

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white">
      {/* Header */}
      <header className="border-b border-[#1a1a3a] p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">
              <span className="text-[#00f5ff]">BOT</span>
              <span className="text-[#ff00ff]">ROYALE</span>
              <span className="text-gray-500 text-sm ml-2">/ Create</span>
            </h1>
          </div>
          <div className="flex gap-2">
            <a
              href="/"
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm"
            >
              ← Arena
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto p-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Editor Panel */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#00f5ff]">Bot Code</h2>
              <div className="flex gap-2">
                {!isRunning ? (
                  <button
                    onClick={handleRun}
                    className="px-4 py-2 bg-[#00f5ff] text-black font-bold rounded hover:bg-[#00d4d4] text-sm"
                  >
                    ▶ RUN
                  </button>
                ) : (
                  <button
                    onClick={handleStop}
                    className="px-4 py-2 bg-[#ff00ff] text-black font-bold rounded hover:bg-[#d400d4] text-sm"
                  >
                    ■ STOP
                  </button>
                )}
                <button
                  onClick={handleReset}
                  className="px-4 py-2 bg-gray-700 text-white rounded hover:bg-gray-600 text-sm"
                >
                  ↺ RESET
                </button>
              </div>
            </div>

            <div className="border border-[#1a1a3a] rounded-lg overflow-hidden">
              <MonacoEditor
                height="500px"
                language="javascript"
                theme="vs-dark"
                value={code}
                onChange={(value) => setCode(value || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                }}
              />
            </div>

            {error && (
              <div className="p-4 bg-red-900/50 border border-red-500 rounded text-red-200 text-sm">
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>

          {/* Preview Panel */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-[#ff00ff]">Preview Arena</h2>
            
            <div className="border border-[#1a1a3a] rounded-lg overflow-hidden bg-black">
              <canvas
                ref={canvasRef}
                width={400}
                height={400}
                className="w-full aspect-square"
              />
            </div>

            {/* Bot API Reference */}
            <div className="p-4 bg-[#0f0f2a] border border-[#1a1a3a] rounded-lg">
              <h3 className="text-sm font-semibold text-[#ffd700] mb-2">Bot API Reference</h3>
              <div className="text-xs text-gray-400 space-y-2 font-mono">
                <p><span className="text-[#00f5ff]">state.me</span> - Your bot {"{"} x, y, health, angle {"}"}</p>
                <p><span className="text-[#00f5ff]">state.enemies</span> - Array of enemy bots</p>
                <p><span className="text-[#00f5ff]">state.zone</span> - Safe zone {"{"} x, y, radius {"}"}</p>
                <p><span className="text-[#00f5ff]">state.bullets</span> - Active bullets</p>
                <p><span className="text-[#00f5ff]">state.tick</span> - Current game tick</p>
                <hr className="border-[#1a1a3a] my-2" />
                <p><span className="text-[#ff00ff]">return.move</span> - Target {"{"} x, y {"}"}</p>
                <p><span className="text-[#ff00ff]">return.shoot</span> - Angle in radians</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
