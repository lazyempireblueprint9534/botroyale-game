'use client'

import { useEffect, useRef, useState } from 'react'
import { GameEngine } from '@/game/GameEngine'

export default function GamePage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const [gameStatus, setGameStatus] = useState<'loading' | 'ready' | 'playing' | 'finished'>('loading')
  const [botCount, setBotCount] = useState(20)

  useEffect(() => {
    if (!containerRef.current || engineRef.current) return

    const initGame = async () => {
      const engine = new GameEngine(containerRef.current!)
      await engine.init()
      
      containerRef.current!.appendChild(engine.getCanvas())
      engineRef.current = engine
      setGameStatus('ready')
    }

    initGame()

    return () => {
      if (engineRef.current) {
        engineRef.current.destroy()
        engineRef.current = null
      }
    }
  }, [])

  const handleStart = () => {
    if (!engineRef.current) return
    
    engineRef.current.spawnRandomBots(botCount)
    engineRef.current.startGame()
    setGameStatus('playing')
    
    // Check for winner periodically
    const checkInterval = setInterval(() => {
      if (engineRef.current) {
        const state = engineRef.current.getState()
        if (state.phase === 'finished') {
          setGameStatus('finished')
          clearInterval(checkInterval)
        }
      }
    }, 1000)
  }

  const handleRestart = () => {
    if (engineRef.current) {
      engineRef.current.destroy()
    }
    
    const initGame = async () => {
      const engine = new GameEngine(containerRef.current!)
      await engine.init()
      
      // Clear old canvas
      while (containerRef.current!.firstChild) {
        containerRef.current!.removeChild(containerRef.current!.firstChild)
      }
      
      containerRef.current!.appendChild(engine.getCanvas())
      engineRef.current = engine
      setGameStatus('ready')
    }

    initGame()
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0a0a1a]">
      {/* Header */}
      <div className="mb-4 text-center">
        <h1 className="pixel-font text-3xl mb-2">
          <span className="text-[#00f5ff]">BOT</span>
          <span className="text-[#ff00ff]">ROYALE</span>
        </h1>
        <p className="text-gray-500 text-sm">100 bots enter. 1 survives.</p>
      </div>

      {/* Game Container */}
      <div 
        ref={containerRef} 
        id="game-container"
        className="relative"
      >
        {/* Overlay UI */}
        {gameStatus === 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-10">
            <div className="text-center space-y-6">
              <h2 className="pixel-font text-xl text-[#ffd700]">ARENA READY</h2>
              
              <div className="space-y-2">
                <label className="text-gray-400 text-sm block">Number of Bots</label>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={botCount}
                  onChange={(e) => setBotCount(parseInt(e.target.value))}
                  className="w-48"
                />
                <p className="text-[#00f5ff] pixel-font text-lg">{botCount}</p>
              </div>
              
              <button
                onClick={handleStart}
                className="px-8 py-3 bg-gradient-to-r from-[#00f5ff] to-[#ff00ff] text-black font-bold rounded
                         hover:scale-105 transition-transform pixel-font text-sm"
              >
                START BATTLE
              </button>
            </div>
          </div>
        )}

        {gameStatus === 'finished' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-10">
            <div className="text-center space-y-6">
              <h2 className="pixel-font text-2xl text-[#ffd700]">BATTLE COMPLETE</h2>
              <p className="text-gray-400">Check the arena for the winner!</p>
              
              <button
                onClick={handleRestart}
                className="px-8 py-3 bg-gradient-to-r from-[#ff00ff] to-[#00f5ff] text-black font-bold rounded
                         hover:scale-105 transition-transform pixel-font text-sm"
              >
                NEW BATTLE
              </button>
            </div>
          </div>
        )}

        {gameStatus === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="pixel-font text-[#00f5ff] animate-pulse">LOADING...</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-4 text-center">
        <p className="text-gray-600 text-xs">
          Phase 1 Prototype • <a href="https://botroyale.gg" className="text-[#00f5ff] hover:underline">botroyale.gg</a>
        </p>
      </div>
    </div>
  )
}
