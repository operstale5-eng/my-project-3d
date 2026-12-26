// v247 ЗОНД: доступ к движку из консоли/автотеста (headless-проверки
// нба и ёлок на РЕАЛЬНОМ рендер-пайплайне игры). Работает ТОЛЬКО когда
// в адресе страницы есть «#probe» — в обычной игре глобалей нет, на
// игру не влияет. Маркеры: v247Probe, installProbe, probeSettings.
import type { Game } from './game'
import type { GameSettings } from './game'
import { useGameStore } from '@/store/gameStore'
import { natureProtoStatus, placeStats, placeNatureInstanced, loadNatureKit } from './nature'
import { groundHeight } from './bridges'

export function probeEnabled(): boolean {
  return typeof window !== 'undefined' && window.location.hash.includes('probe')
}

/** настройки из хеша: #probe&mode=winter&quality=low */
export function probeSettings(s: GameSettings): GameSettings {
  if (!probeEnabled()) return s
  const h = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  const out = { ...s }
  const mode = h.get('mode')
  if (mode === 'winter' || mode === 'free' || mode === 'br') out.mode = mode
  const q = h.get('quality')
  if (q === 'low' || q === 'high' || q === 'ultra') out.quality = q
  const bots = h.get('bots')
  if (bots) out.botCount = Math.max(0, Number(bots) || 0)
  return out
}

/** v249.3: лайт-зонд (#probe?lite=N) — киты не грузятся, иначе
 *  полный рендер под swiftshader в песочнице 4 ГБ падает по OOM раньше,
 *  чем соберётся паспорт расстановки. Уровни: 1 — без кита природы
 *  (37 моделей, ~1.5 ГБ декодированных текстур); 2 — + без арсенала
 *  и HQ-фауны (остаётся процедурный фолбэк); 3 — + без спавна лута.
 *  В обычной игре флага нет — на игру не влияет. */
export function probeLite(level = 1): boolean {
  if (!probeEnabled()) return false
  const h = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  return (Number(h.get('lite')) || 0) >= level
}

export function installProbeGlobals(): void {
  if (!probeEnabled()) return
  const w = window as unknown as Record<string, unknown>
  w.__store = useGameStore
  // v250: THREE-классы для аудита сцены из headless-зонда (без
  // GPU-рендера — обход дерева + ручной фрустум; только при #probe)
  import('three').then(T => { w.__THREE = T })
}

export function installProbeGame(game: Game): void {
  if (!probeEnabled()) return
  const w = window as unknown as Record<string, unknown>
  w.__game = game
  // v261: точки заменённых объектов для headless-аудита (остановки
  // на местах старых павильонов, сегменты забора с егозой)
  import('./world').then(m => {
    w.__BUS_STOPS = m.BUS_STOPS
    w.__NEW_SPOTS = m.NEW_SPOTS
  })
  // шпаргалка вида «один экземпляр каждого вида» перед игроком:
  // x,z — точка перед камерой, yaw — куда смотрит камера (viewYaw)
  w.__probe = {
    nat: () => ({ protos: natureProtoStatus(), place: { ...placeStats } }),
    lineup: (keys: string[], x: number, z: number, yaw: number, y: number, step = 5) => {
      const g = game as unknown as { scene: import('three').Scene }
      const res: Record<string, boolean> = {}
      const rx = Math.cos(yaw), rz = -Math.sin(yaw)   // «вправо» от взгляда
      keys.forEach((k, i) => {
        const off = (i - (keys.length - 1) / 2) * step
        res[k] = placeNatureInstanced(g.scene, k, x + rx * off, z + rz * off, y, k === 'fir_small' ? 2.2 : 7, 0.1, 0)
      })
      return res
    },
    kit: (winter: boolean) => loadNatureKit(winter),
    // v254: высота земли под колесом — живой аудит подвески (зазор шина—земля)
    ground: (x: number, z: number, y: number) => groundHeight(x, z, y),
  }
}
