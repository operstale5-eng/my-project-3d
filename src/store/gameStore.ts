// ============================================================
// UI-состояние игры (zustand) — мост движок → React
// ============================================================

import { create } from 'zustand'
import type { HUDState, MatchResult, GameSettings, KillFeedEntry } from '@/lib/game/game'

export type Screen = 'menu' | 'game' | 'controls' | 'settings'

interface PersistStats {
  matches: number
  wins: number
  kills: number
  bestPlace: number
  topKills: number
}

function loadStats(): PersistStats {
  if (typeof window === 'undefined') return { matches: 0, wins: 0, kills: 0, bestPlace: 100, topKills: 0 }
  try {
    const raw = window.localStorage.getItem('br_stats')
    if (raw) return JSON.parse(raw) as PersistStats
  } catch { /* noop */ }
  return { matches: 0, wins: 0, kills: 0, bestPlace: 100, topKills: 0 }
}

function saveStats(s: PersistStats) {
  try { window.localStorage.setItem('br_stats', JSON.stringify(s)) } catch { /* noop */ }
}

export interface GameStore {
  screen: Screen
  hud: HUDState | null
  killFeed: KillFeedEntry[]
  result: MatchResult
  inventoryOpen: boolean
  mapOpen: boolean
  paused: boolean
  spectating: boolean
  settings: GameSettings
  stats: PersistStats
  pickupToast: string | null

  setScreen: (s: Screen) => void
  setHUD: (h: HUDState) => void
  addKill: (e: KillFeedEntry) => void
  setResult: (r: MatchResult) => void
  setInventoryOpen: (v: boolean) => void
  setMapOpen: (v: boolean) => void
  setPaused: (v: boolean) => void
  setSpectating: (v: boolean) => void
  setSettings: (s: Partial<GameSettings>) => void
  recordResult: (r: NonNullable<MatchResult>) => void
  setPickupToast: (t: string | null) => void
  lootPrompt: string | null
  setLootPrompt: (v: string | null) => void
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'menu',
  hud: null,
  killFeed: [],
  result: null,
  inventoryOpen: false,
  mapOpen: false,
  paused: false,
  spectating: false,
  lootPrompt: null,
  pickupToast: null,
  settings: {
    sensitivity: 1.0,
    fov: 75,
    volume: 0.7,
    quality: 'high',
    difficulty: 'normal',
    botCount: 29,
  },
  stats: loadStats(),

  setScreen: (s) => set({ screen: s }),
  setHUD: (h) => set({ hud: h }),
  addKill: (e) => set({ killFeed: [...get().killFeed.slice(-4), e] }),
  setResult: (r) => set({ result: r }),
  setInventoryOpen: (v) => set({ inventoryOpen: v }),
  setMapOpen: (v) => set({ mapOpen: v }),
  setPaused: (v) => set({ paused: v }),
  setSpectating: (v) => set({ spectating: v }),
  setLootPrompt: (v) => set({ lootPrompt: v }),
  setPickupToast: (t) => set({ pickupToast: t }),
  setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
  recordResult: (r) => {
    const st = { ...get().stats }
    st.matches++
    st.kills += r.kills
    if (r.win) st.wins++
    if (r.place < st.bestPlace) st.bestPlace = r.place
    if (r.kills > st.topKills) st.topKills = r.kills
    saveStats(st)
    set({ stats: st })
  },
}))
