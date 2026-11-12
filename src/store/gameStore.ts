// ============================================================
// UI-состояние игры (zustand) — мост движок → React
// ============================================================

import { create } from 'zustand'
import { rankFor } from '@/lib/game/constants'
import type { HUDState, MatchResult, GameSettings, KillFeedEntry } from '@/lib/game/game'

export type Screen = 'menu' | 'game' | 'controls' | 'settings'

interface PersistStats {
  matches: number
  wins: number
  kills: number
  bestPlace: number
  topKills: number
  xp: number
  headshots: number
}

function loadStats(): PersistStats {
  if (typeof window === 'undefined') return { matches: 0, wins: 0, kills: 0, bestPlace: 100, topKills: 0, xp: 0, headshots: 0 }
  try {
    const raw = window.localStorage.getItem('br_stats')
    if (raw) {
      const s = JSON.parse(raw) as Partial<PersistStats>
      return {
        matches: s.matches ?? 0,
        wins: s.wins ?? 0,
        kills: s.kills ?? 0,
        bestPlace: s.bestPlace ?? 100,
        topKills: s.topKills ?? 0,
        xp: s.xp ?? 0,
        headshots: s.headshots ?? 0,
      }
    }
  } catch { /* noop */ }
  return { matches: 0, wins: 0, kills: 0, bestPlace: 100, topKills: 0, xp: 0, headshots: 0 }
}

function saveStats(s: PersistStats) {
  try { window.localStorage.setItem('br_stats', JSON.stringify(s)) } catch { /* noop */ }
}

export interface EventToast {
  title: string
  sub: string
  t: number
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
  lastXpGain: number
  rankUp: string | null   // новое звание после матча
  // v15 «ШТУРМ»: боевые тосты (ПЕРВАЯ КРОВЬ, ДУБЛЬ...) и сброс
  // «протекающего» состояния между матчами
  eventToast: EventToast | null
  pushEventToast: (title: string, sub: string) => void
  resetTransient: () => void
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
  lastXpGain: 0,
  rankUp: null,
  settings: {
    sensitivity: 1.0,
    fov: 75,
    volume: 0.7,
    quality: 'high',
    difficulty: 'normal',
    botCount: 29,
    // v75 «СВОБОДНЫЙ МИР»: 'br' (обычный матч) по умолчанию;
    // кнопка «СВОБОДНЫЙ МИР» в меню переключает перед стартом
    mode: 'br',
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
  eventToast: null,
  pushEventToast: (title, sub) => set({ eventToast: { title, sub, t: performance.now() } }),
  // v15: очистка «прошлого матча» при старте нового / выходе в лобби —
  // HUD, килл-фид, тосты и звание не должны протекать в новый матч
  resetTransient: () => set({
    hud: null,
    killFeed: [],
    lootPrompt: null,
    pickupToast: null,
    eventToast: null,
    lastXpGain: 0,
    rankUp: null,
  }),
  setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
  recordResult: (r) => {
    const prevRank = rankFor(get().stats.xp).name
    const st = { ...get().stats }
    st.matches++
    st.kills += r.kills
    if (r.win) st.wins++
    if (r.place < st.bestPlace) st.bestPlace = r.place
    if (r.kills > st.topKills) st.topKills = r.kills
    st.headshots += r.headshots ?? 0
    // XP: убийства ×30, победа +500, выживание +10/мин, место +5 за строчку выше 30-го
    const xpGain = r.kills * 30 + (r.win ? 500 : 0) + Math.round(r.time / 6) + Math.max(0, 30 - r.place) * 5
    st.xp += xpGain
    saveStats(st)
    const newRank = rankFor(st.xp).name
    set({ stats: st, lastXpGain: xpGain, rankUp: newRank !== prevRank ? newRank : null })
  },
}))
