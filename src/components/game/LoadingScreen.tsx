'use client'
// v196 «ЭКРАН ЗАГРУЗКИ»: юзер увидел у офлайн-игр «всё грузится при
// старте» — делаем так же: матч не начинается, пока не готовы
// оружие (20 GLB) и масс-лес P0 (9 моделей), либо юзер не нажал
// «ИГРАТЬ СЕЙЧАС». Прогресс живой: считается из движка (не таймер).
import { useEffect, useRef, useState } from 'react'
import { realGunsReady, loadRealGuns } from '@/lib/game/weapons3d'
import { natureP0Progress, loadNatureKit } from '@/lib/game/nature'
import { GAME_VERSION } from '@/lib/game/constants'

export interface LoadProgress { pct: number; label: string; ready: boolean }

export default function LoadingScreen({ onEnter }: { onEnter: () => void }) {
  const [p, setP] = useState<LoadProgress>({ pct: 0, label: 'подготовка острова…', ready: false })
  const [auto, setAuto] = useState(true)
  // v196: ПРОГРЕВ — киты грузятся не в конструкторе Game (он позже),
  // а прямо здесь, при появлении экрана. Обе функции идемпотентны:
  // повторный вызов в конструкторе Game вернёт тот же промис.
  useEffect(() => {
    if (typeof window === 'undefined') return
    try { void loadRealGuns() } catch { /* уже грузится */ }
    try { void loadNatureKit() } catch { /* уже грузится */ }
  }, [])
  const [tips] = useState(() => {
    const tips = [
      '[F] — посадка в транспорт и высадка · в полёте на ИКАРе — прыжок с парашютом',
      'Ночью работает ПНВ [N] — берегите батарею, «ЗАРЯ» её слепит',
      'Зоны обстрела подсвечиваются красным — уходите с линии огня',
      'Лут в домах открывается ближе 2 м — ищите аптеки в санатории',
      'Остров Страха — за мостом на юго-востоке; там страшно и дорого',
      'ИКАР ждёт на ВПП «БЕРЁЗА» — северо-восток острова',
      'Транспорт заправляется на заправке у Лугового',
      'Пещера Страха открывается фонариком — в темноте живут кристаллы',
    ]
    return tips
  })
  const [tipI, setTipI] = useState(0)
  const rafRef = useRef(0)

  useEffect(() => {
    const t = setInterval(() => setTipI(i => (i + 1) % tips.length), 6000)
    return () => clearInterval(t)
  }, [tips.length])

  useEffect(() => {
    const tick = () => {
      const g = realGunsReady() ? 1 : 0.1
      const n = natureP0Progress()
      // оружие 40% + природа 60%: без леса по острову бегать скучно
      const pct = Math.min(100, Math.round(g * 40 + n * 60))
      let label = 'загрузка арсенала…'
      if (g >= 1 && n < 1) label = 'высадка леса на остров…'
      if (g >= 1 && n >= 1) label = 'готово!'
      setP({ pct, label, ready: g >= 1 && n >= 1 })
      if (g >= 1 && n >= 1) return
      rafRef.current = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  // авто-вход при готовности
  useEffect(() => {
    if (auto && p.ready) onEnter()
  }, [auto, p.ready, onEnter])

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b1420] via-[#10202e] to-[#0b1420] text-slate-100">
      {/* летящий АН-2 силуэтом (CSS) */}
      <div className="relative mb-10 h-24 w-full max-w-xl overflow-hidden">
        <div className="absolute inset-0 flex items-center opacity-40"
          style={{ background: 'repeating-linear-gradient(90deg, transparent 0 46px, rgba(148,163,184,.25) 46px 48px)' }} />
        <div className="an2-fly absolute top-6 text-4xl" style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,.6))' }}>✈</div>
        <div className="absolute bottom-1 left-0 right-0 text-center text-xs tracking-[0.3em] text-slate-400">СТАЛЬНОЙ РЕВЕРС · {GAME_VERSION.split(' ')[0]}</div>
      </div>

      <div className="w-full max-w-md px-8">
        <div className="mb-2 flex justify-between text-xs text-slate-400">
          <span>{p.label}</span>
          <span className="tabular-nums">{p.pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-[width] duration-300"
            style={{ width: `${p.pct}%` }} />
        </div>
        {/* чек-лист */}
        <div className="mt-4 space-y-1 font-mono text-[11px] text-slate-400">
          <div>{realGunsReady() ? '✓' : '…'} арсенал (20 стволов)</div>
          <div>{natureP0Progress() >= 1 ? '✓' : '…'} лес острова ({Math.round(natureP0Progress() * 9)}/9)</div>
          <div className="text-slate-600">остальное доезжает уже в матче</div>
        </div>

        <div className="mt-6 min-h-[3rem] rounded border border-slate-800 bg-slate-900/60 p-3 text-xs leading-relaxed text-slate-300">
          <span className="text-amber-400">СОВЕТ: </span>{tips[tipI]}
        </div>

        <button
          onClick={onEnter}
          className="mt-6 w-full rounded border border-amber-500/60 bg-amber-500/10 px-4 py-3 text-sm font-bold tracking-wider text-amber-300 transition hover:bg-amber-500/20"
        >
          {p.ready ? 'ВЫСАДКА' : 'ИГРАТЬ СЕЙЧАС (без ожидания)'}
        </button>
        <label className="mt-3 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="accent-amber-500" />
          входить автоматически при готовности
        </label>
      </div>

      <style>{`
        @keyframes an2fly { 0% { left: -8%; } 100% { left: 104%; } }
        .an2-fly { animation: an2fly 7s linear infinite; }
        @keyframes fadeTip { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; } }
      `}</style>
    </div>
  )
}
