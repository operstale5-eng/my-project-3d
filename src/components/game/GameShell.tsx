// ============================================================
// GameShell: монтирует движок, ввод (мышь/клавиатура), пауза
// ============================================================

'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import { Game } from '@/lib/game/game'
import type { GameSettings } from '@/lib/game/game'
import { audio } from '@/lib/game/audio'
import { useGameStore } from '@/store/gameStore'
import HUD from './HUD'
import InventoryUI from './InventoryUI'
import EndScreen from './EndScreen'
import MainMenu from './MainMenu'

declare global {
  interface Window { __gameRef?: { current: Game | null } }
}

export default function GameShell() {
  const screen = useGameStore(s => s.screen)
  const setScreen = useGameStore(s => s.setScreen)
  const setHUD = useGameStore(s => s.setHUD)
  const addKill = useGameStore(s => s.addKill)
  const setResult = useGameStore(s => s.setResult)
  const recordResult = useGameStore(s => s.recordResult)
  const setInventoryOpen = useGameStore(s => s.setInventoryOpen)
  const setMapOpen = useGameStore(s => s.setMapOpen)
  const inventoryOpen = useGameStore(s => s.inventoryOpen)
  const mapOpen = useGameStore(s => s.mapOpen)
  const paused = useGameStore(s => s.paused)
  const result = useGameStore(s => s.result)
  const setSpectating = useGameStore(s => s.setSpectating)
  const setPaused = useGameStore(s => s.setPaused)
  const settings = useGameStore(s => s.settings)
  const setSettings = useGameStore(s => s.setSettings)
  const setLootPrompt = useGameStore(s => s.setLootPrompt)
  const setPickupToast = useGameStore(s => s.setPickupToast)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<Game | null>(null)
  const rafRef = useRef(0)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [gameKey, setGameKey] = useState(0)
  const [mouseLocked, setMouseLocked] = useState(false)

  useEffect(() => {
    window.__gameRef = gameRef
    const onLockChange = () => setMouseLocked(document.pointerLockElement === canvasRef.current)
    document.addEventListener('pointerlockchange', onLockChange)
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange)
      if (window.__gameRef) window.__gameRef.current = null
    }
  }, [])

  // ------------------------------------------------------------
  // Запуск матча: игра создаётся в эффекте ниже после монтирования канваса
  // ------------------------------------------------------------
  const startMatch = useCallback(() => {
    if (gameRef.current) {
      gameRef.current.dispose()
      gameRef.current = null
    }
    setResult(null)
    setSpectating(false)
    setInventoryOpen(false)
    setMapOpen(false)
    setPaused(false)
    setGameKey(k => k + 1)
    setScreen('game')
  }, [setScreen, setResult, setSpectating, setInventoryOpen, setMapOpen, setPaused])

  // ------------------------------------------------------------
  // Создание игры + игровой цикл (один эффект — без setState внутри)
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game' || !canvasRef.current || gameRef.current) return
    const s: GameSettings = { ...settings }
    const game = new Game(canvasRef.current, s, {
      onHUD: h => setHUD(h),
      onKillFeed: e => addKill(e),
      onMatchEnd: r => { setResult(r); recordResult(r) },
      onLootPrompt: p => setLootPrompt(p),
      onSpectateEnd: () => {
        // матч в наблюдении закончился — показываем итог с победителем
        setSpectating(false)
        const g = gameRef.current
        if (g?.result) setResult(g.result)
      },
    })
    gameRef.current = game
    game.start()

    const loop = () => {
      const g = gameRef.current
      if (g && !g.isDisposed()) {
        const st = useGameStore.getState()
        // в режиме наблюдателя матч жив — ввод игрока отключён, но ESC работает
        const anyUi = st.inventoryOpen || st.mapOpen || st.paused
          || (st.result !== null && !st.spectating)
        if (anyUi) {
          g.player.keys = {}
          g.player.firing = false
        }
        g.update()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, gameKey, settings, setHUD, addKill, setResult, recordResult, setLootPrompt])

  // ------------------------------------------------------------
  // Ввод
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game') return

    const onKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current
      if (!g) return
      const anyUi = useGameStore.getState().inventoryOpen || useGameStore.getState().mapOpen || useGameStore.getState().paused
      if (e.code === 'Tab') {
        e.preventDefault()
        const cur = useGameStore.getState().inventoryOpen
        setInventoryOpen(!cur)
        setMapOpen(false)
        document.exitPointerLock?.()
        return
      }
      if (e.code === 'KeyM') {
        const cur = useGameStore.getState().mapOpen
        setMapOpen(!cur)
        setInventoryOpen(false)
        document.exitPointerLock?.()
        return
      }
      if (e.code === 'Escape') {
        e.preventDefault()
        const cur = useGameStore.getState().paused
        setPaused(!cur)
        setInventoryOpen(false)
        setMapOpen(false)
        if (!cur) document.exitPointerLock?.()
        return
      }
      // в режиме наблюдателя F переключает ботов
      if (gameRef.current?.spectating) {
        if (e.code === 'KeyF') gameRef.current.cycleSpectate()
        return
      }
      if (anyUi) return

      g.player.keys[e.code] = true
      // v12: ПРОБЕЛ тоже раскрывает парашют (раньше — только ЛКМ,
      // хотя подсказка в HUD обещала F)
      if (e.code === 'Space' && g.player.state === 'freefall') {
        g.player.openParachute()
        return
      }
      if (e.code === 'KeyF') {
        // прыжок с самолёта, парашют или подбор
        if (g.phase === 'plane' && !(g as unknown as { planeJumped: boolean }).planeJumped) {
          g.jumpFromPlane()
        } else if (g.player.state === 'freefall') {
          g.player.openParachute()
        } else {
          const label = g.interact()
          if (label) {
            setPickupToast(label)
            if (toastTimer.current) clearTimeout(toastTimer.current)
            toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
          }
        }
      }
      if (e.code === 'KeyZ') g.player.toggleProne()
      if (e.code === 'KeyR') g.player.tryReload()
      if (e.code === 'Digit1') g.player.switchSlot(0)
      if (e.code === 'Digit2') g.player.switchSlot(1)
      if (e.code === 'Digit3') g.player.switchSlot(2)
      if (e.code === 'Digit4') g.player.switchSlot(3)
      if (e.code === 'KeyG') g.throwGrenade()
      if (e.code === 'KeyH') g.throwSmoke()
      if (e.code === 'KeyJ') g.throwMolotov()
      // v13 «ЗАРЯ»: светошумовая граната
      if (e.code === 'KeyK') g.throwFlash()
      // v12 БАГФИКС: медпакет был без хоткея — предмет нельзя было применить
      if (e.code === 'Digit5') g.player.useHeal('medkit')
      if (e.code === 'Digit7') g.player.useHeal('bandage')
      if (e.code === 'Digit8') g.player.useHeal('firstaid')
      if (e.code === 'Digit9') g.player.useHeal('energy')
      if (e.code === 'Digit0') g.player.useHeal('painkiller')
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const g = gameRef.current
      if (!g) return
      g.player.keys[e.code] = false
    }

    const onMouseDown = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      const anyUi = useGameStore.getState().inventoryOpen || useGameStore.getState().mapOpen || useGameStore.getState().paused
      if (anyUi) return
      // клик по канвасу → pointer lock
      if (document.pointerLockElement !== canvasRef.current) {
        canvasRef.current?.requestPointerLock?.()
        audio.resume()
        return
      }
      if (e.button === 0) {
        g.player.firing = true
        if (g.player.state === 'freefall') g.player.openParachute()
        else g.player.tryFire()
      }
      if (e.button === 2) g.player.ads = true
    }

    const onMouseUp = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      if (e.button === 0) g.player.firing = false
      if (e.button === 2) g.player.ads = false
    }

    const onMouseMove = (e: MouseEvent) => {
      const g = gameRef.current
      if (!g) return
      if (document.pointerLockElement === canvasRef.current) {
        g.player.onMouseMove(e.movementX, e.movementY)
      }
    }

    const onContext = (e: Event) => e.preventDefault()
    const onWheel = (e: WheelEvent) => {
      const g = gameRef.current
      if (!g) return
      const anyUi = useGameStore.getState().inventoryOpen || useGameStore.getState().mapOpen
      if (anyUi) return
      const dir = e.deltaY > 0 ? 1 : -1
      let slot = g.player.inv.activeSlot
      for (let i = 0; i < 4; i++) {
        slot = (slot + dir + 4) % 4
        if (g.player.inv.slots[slot].weaponId !== null) break
      }
      g.player.switchSlot(slot)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('keyup', onKeyUp)
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mouseup', onMouseUp)
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('contextmenu', onContext)
    document.addEventListener('wheel', onWheel, { passive: true })

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('keyup', onKeyUp)
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('mouseup', onMouseUp)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('contextmenu', onContext)
      document.removeEventListener('wheel', onWheel as EventListener)
    }
  }, [screen, setInventoryOpen, setMapOpen, setPaused, setPickupToast])

  // ------------------------------------------------------------
  // Автоогонь (зажатая ЛКМ)
  // ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game') return
    const iv = setInterval(() => {
      const g = gameRef.current
      if (!g) return
      if (g.player.firing && document.pointerLockElement === canvasRef.current) {
        const w = g.player.activeWeapon()
        const auto = w.cls === 'smg' || w.cls === 'ar' || w.cls === 'lmg' || w.cls === 'melee'
        if (auto) g.player.tryFire()
      }
    }, 50)
    return () => clearInterval(iv)
  }, [screen])

  // ------------------------------------------------------------
  const exitToLobby = () => {
    if (gameRef.current) {
      gameRef.current.dispose()
      gameRef.current = null
    }
    setResult(null)
    setSpectating(false)
    setPaused(false)
    setInventoryOpen(false)
    setMapOpen(false)
    setScreen('menu')
    document.exitPointerLock?.()
  }

  // ------------------------------------------------------------
  return (
    <div className="fixed inset-0 bg-black">
      {screen === 'menu' && <MainMenu onStart={startMatch} />}

      {screen === 'game' && (
        <>
          <canvas
            key={gameKey}
            ref={canvasRef}
            className="absolute inset-0 w-full h-full block cursor-crosshair"
          />

          {/* Подсказка захвата мыши */}
          {!mouseLocked && !paused && !inventoryOpen && !mapOpen && !result && (
            <div className="absolute inset-0 z-[38] flex items-center justify-center pointer-events-none">
              <div className="bg-black/70 border border-white/25 rounded-lg px-8 py-4 text-center font-mono text-white">
                <div className="text-lg font-bold tracking-widest">КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ</div>
                <div className="text-xs text-white/60 mt-1">WASD — движение · ЛКМ — огонь · F — прыжок/подбор · ESC — пауза</div>
              </div>
            </div>
          )}

          <HUD gameRef={gameRef} />
          <InventoryUI gameRef={gameRef} />

          {/* Пауза */}
          {paused && (
            <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center font-mono">
              <div className="bg-neutral-900/95 border border-white/15 rounded-lg p-6 w-80 text-white space-y-4">
                <h2 className="text-lg font-bold text-yellow-100 text-center tracking-widest">ПАУЗА</h2>

                <label className="block text-xs">
                  <span className="text-white/60">Чувствительность: {settings.sensitivity.toFixed(1)}</span>
                  <input type="range" min={0.3} max={3} step={0.1} value={settings.sensitivity}
                    onChange={e => {
                      setSettings({ sensitivity: parseFloat(e.target.value) })
                      if (gameRef.current) gameRef.current.player.sensitivity = parseFloat(e.target.value)
                    }}
                    className="w-full mt-1 accent-yellow-500" />
                </label>
                <label className="block text-xs">
                  <span className="text-white/60">Громкость: {Math.round(settings.volume * 100)}%</span>
                  <input type="range" min={0} max={1} step={0.05} value={settings.volume}
                    onChange={e => {
                      const v = parseFloat(e.target.value)
                      setSettings({ volume: v })
                      audio.setVolume(v)
                    }}
                    className="w-full mt-1 accent-yellow-500" />
                </label>

                <button
                  onClick={() => { setPaused(false); canvasRef.current?.requestPointerLock?.() }}
                  className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded text-sm tracking-wider"
                >
                  ПРОДОЛЖИТЬ
                </button>
                <button
                  onClick={exitToLobby}
                  className="w-full py-2.5 bg-black/50 border border-white/20 hover:border-red-400/60 text-white/80 font-bold rounded text-sm tracking-wider"
                >
                  ПОКИНУТЬ МАТЧ
                </button>
              </div>
            </div>
          )}

          <EndScreen onLobby={exitToLobby} onSpectate={() => {
            gameRef.current?.startSpectate()
            setSpectating(true)
          }} />

          {/* Затемнение при открытом UI */}
          {(inventoryOpen || mapOpen) && !paused && <div className="absolute inset-0 bg-black/40 z-[35]" />}
        </>
      )}
    </div>
  )
}
