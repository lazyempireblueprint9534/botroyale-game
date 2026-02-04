'use client'

import { useEffect, useRef, useCallback } from 'react'
import { useQuery, useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { Id } from '@/convex/_generated/dataModel'
import { useParams } from 'next/navigation'
import Link from 'next/link'

const COLORS = {
  BACKGROUND: 0x0a0a1a,
  GRID: '#1a1a3a',
  ZONE_SAFE: '#00f5ff',
  ZONE_DANGER: '#ff00ff',
  BULLET: '#ffd700',
  BOT_COLORS: ['#00f5ff', '#ff00ff', '#ffd700', '#00ff88', '#ff6b6b', '#a855f7', '#06b6d4', '#f59e0b'],
}

export default function MatchPage() {
  const params = useParams()
  const matchId = params.id as Id<'matches'>
  
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lastRenderRef = useRef<number>(0)
  
  // Real-time queries from Convex
  const match = useQuery(api.matches.getMatch, { matchId })
  const matchState = useQuery(api.matches.getMatchState, { matchId })
  
  // Track spectator join/leave
  const joinSpectate = useMutation(api.matches.joinSpectate)
  const leaveSpectate = useMutation(api.matches.leaveSpectate)

  // Join as spectator on mount
  useEffect(() => {
    if (matchId) {
      joinSpectate({ matchId })
      return () => {
        leaveSpectate({ matchId })
      }
    }
  }, [matchId, joinSpectate, leaveSpectate])

  // Render game state
  const render = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !matchState) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Clear
    ctx.fillStyle = '#0a0a1a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Draw grid
    ctx.strokeStyle = COLORS.GRID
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
    const zone = matchState.zone
    
    // Current zone
    ctx.strokeStyle = COLORS.ZONE_SAFE
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2)
    ctx.stroke()

    // Target zone (if shrinking)
    if (zone.targetRadius < zone.radius) {
      ctx.strokeStyle = COLORS.ZONE_DANGER
      ctx.lineWidth = 2
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.arc(zone.x, zone.y, zone.targetRadius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Draw bullets
    ctx.fillStyle = COLORS.BULLET
    for (const bullet of matchState.bullets) {
      ctx.beginPath()
      ctx.arc(bullet.x, bullet.y, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // Draw bots
    for (let i = 0; i < matchState.botsState.length; i++) {
      const bot = matchState.botsState[i]
      
      if (!bot.alive) {
        // Dead bot - X mark
        ctx.strokeStyle = '#444'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(bot.x - 6, bot.y - 6)
        ctx.lineTo(bot.x + 6, bot.y + 6)
        ctx.moveTo(bot.x + 6, bot.y - 6)
        ctx.lineTo(bot.x - 6, bot.y + 6)
        ctx.stroke()
        continue
      }

      const color = COLORS.BOT_COLORS[i % COLORS.BOT_COLORS.length]

      // Bot body
      ctx.fillStyle = color
      ctx.fillRect(bot.x - 8, bot.y - 8, 16, 16)

      // Direction indicator
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(bot.x, bot.y)
      ctx.lineTo(
        bot.x + Math.cos(bot.angle) * 12,
        bot.y + Math.sin(bot.angle) * 12
      )
      ctx.stroke()

      // Health bar
      const healthPct = bot.health / 100
      ctx.fillStyle = '#333'
      ctx.fillRect(bot.x - 10, bot.y - 14, 20, 3)
      ctx.fillStyle = healthPct > 0.5 ? '#0f0' : healthPct > 0.25 ? '#ff0' : '#f00'
      ctx.fillRect(bot.x - 10, bot.y - 14, 20 * healthPct, 3)

      // Kill count badge (if > 0)
      if (bot.kills > 0) {
        ctx.fillStyle = '#ffd700'
        ctx.font = 'bold 8px monospace'
        ctx.fillText(`${bot.kills}`, bot.x + 10, bot.y - 8)
      }
    }

    // UI Overlay
    const aliveBots = matchState.botsState.filter(b => b.alive).length
    const totalBots = matchState.botsState.length

    ctx.fillStyle = '#00f5ff'
    ctx.font = '14px monospace'
    ctx.fillText(`BOTS: ${aliveBots}/${totalBots}`, 10, 25)
    ctx.fillText(`TICK: ${matchState.tick}`, 10, 45)
    ctx.fillText(`ZONE: ${Math.round(zone.radius)}`, 10, 65)

    // Winner announcement
    if (aliveBots <= 1 && match?.status === 'finished') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      ctx.fillStyle = '#ffd700'
      ctx.font = 'bold 32px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('MATCH COMPLETE', canvas.width / 2, canvas.height / 2 - 20)
      
      if (aliveBots === 1) {
        const winner = matchState.botsState.find(b => b.alive)
        if (winner) {
          ctx.fillStyle = '#00f5ff'
          ctx.font = '16px monospace'
          ctx.fillText(`Winner survives with ${winner.health} HP!`, canvas.width / 2, canvas.height / 2 + 20)
        }
      }
      ctx.textAlign = 'left'
    }

  }, [matchState, match])

  // Re-render when state updates
  useEffect(() => {
    render()
  }, [matchState, render])

  // Copy share link
  const copyShareLink = () => {
    const url = window.location.href
    navigator.clipboard.writeText(url)
    alert('Link copied!')
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex items-center justify-center">
        <div className="text-center">
          <div className="text-[#00f5ff] text-xl animate-pulse">Loading match...</div>
          <Link href="/" className="text-gray-500 text-sm hover:text-[#00f5ff] mt-4 block">
            ← Back to Arena
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white">
      {/* Header */}
      <header className="border-b border-[#1a1a3a] p-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">
              <span className="text-[#00f5ff]">BOT</span>
              <span className="text-[#ff00ff]">ROYALE</span>
              <span className="text-gray-500 text-sm ml-2">/ Match</span>
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-gray-400">
              <span className="text-[#00f5ff]">👁 {match.spectators || 0}</span> watching
            </div>
            <button
              onClick={copyShareLink}
              className="px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded text-sm"
            >
              📋 Share
            </button>
            <Link
              href="/"
              className="px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded text-sm"
            >
              ← Arena
            </Link>
          </div>
        </div>
      </header>

      {/* Match Info Bar */}
      <div className="bg-[#0f0f2a] border-b border-[#1a1a3a] py-2 px-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between text-sm">
          <div className="flex items-center gap-6">
            <span className={`px-2 py-1 rounded text-xs font-bold ${
              match.status === 'active' ? 'bg-green-600' : 
              match.status === 'finished' ? 'bg-gray-600' : 'bg-yellow-600'
            }`}>
              {match.status?.toUpperCase()}
            </span>
            <span className="text-gray-400">
              Match ID: <span className="text-[#00f5ff] font-mono">{matchId.slice(-8)}</span>
            </span>
          </div>
          <div className="text-gray-400">
            Started: {new Date(match.startedAt).toLocaleTimeString()}
          </div>
        </div>
      </div>

      {/* Game Canvas */}
      <div className="max-w-5xl mx-auto p-4">
        <div className="flex gap-6">
          {/* Main Arena */}
          <div className="flex-1">
            <div className="border border-[#1a1a3a] rounded-lg overflow-hidden bg-black">
              <canvas
                ref={canvasRef}
                width={800}
                height={800}
                className="w-full aspect-square"
              />
            </div>
          </div>

          {/* Sidebar - Leaderboard */}
          <div className="w-64 space-y-4">
            <div className="bg-[#0f0f2a] border border-[#1a1a3a] rounded-lg p-4">
              <h3 className="text-sm font-bold text-[#ffd700] mb-3">LEADERBOARD</h3>
              <div className="space-y-2">
                {matchState?.botsState
                  .slice()
                  .sort((a, b) => {
                    // Sort by alive first, then by kills, then by health
                    if (a.alive !== b.alive) return b.alive ? 1 : -1
                    if (a.kills !== b.kills) return b.kills - a.kills
                    return b.health - a.health
                  })
                  .slice(0, 10)
                  .map((bot, i) => (
                    <div
                      key={i}
                      className={`flex items-center justify-between text-xs ${
                        bot.alive ? 'text-white' : 'text-gray-600'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm"
                          style={{ backgroundColor: bot.alive ? COLORS.BOT_COLORS[i % COLORS.BOT_COLORS.length] : '#444' }}
                        />
                        <span>Bot {i + 1}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[#ffd700]">{bot.kills}🔥</span>
                        <span className={bot.alive ? 'text-green-400' : 'text-red-400'}>
                          {bot.alive ? `${bot.health}HP` : '💀'}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-[#0f0f2a] border border-[#1a1a3a] rounded-lg p-4">
              <h3 className="text-sm font-bold text-[#00f5ff] mb-3">ACTIONS</h3>
              <div className="space-y-2">
                <Link
                  href="/create"
                  className="block w-full px-3 py-2 bg-gradient-to-r from-[#00f5ff] to-[#ff00ff] text-black text-center text-sm font-bold rounded hover:opacity-90"
                >
                  🤖 Create Your Bot
                </Link>
                <Link
                  href="/"
                  className="block w-full px-3 py-2 bg-gray-800 text-center text-sm rounded hover:bg-gray-700"
                >
                  🎮 Join Arena
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
