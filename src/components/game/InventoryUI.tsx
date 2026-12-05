// ============================================================
// Инвентарь (TAB): оружие, патроны, лечение, броня
// Снапшот данных — через эффект, не в рендере
// ============================================================

'use client'

import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/gameStore'
import { WEAPONS, HEALS, AMMO_NAMES, ATTACHMENTS } from '@/lib/game/constants'
import type { AmmoType } from '@/lib/game/constants'
import type { Game } from '@/lib/game/game'

const AMMO_ORDER: AmmoType[] = ['9mm', '45acp', '556', '545', '762', '12g', '300mag', '939', 'rocket', 'bolt', 'flare'] // v25: + '545' · v31: + 'bolt' · v61: + 'flare'
// v49 БАГФИКС «мёртвый предмет»: «Дичь жареная» (охота) и «Рыба жареная»
// (рыбалка) подбирались в heals, но НЕ отображались в TAB и не имели
// хоткея — весь цикл охоты/ужения давал «мёртвый» лут. Теперь видны
// и применяются (дичь — Т, рыба — 6)
// v51 БАГФИКС «рецидив»: грибы (v50) внесли тот же дефект заново —
// Y-хоткея не было ни в TAB, ни в HUD. Гриб — в списке + хоткей Y
const HEAL_ORDER = ['bandage', 'firstaid', 'medkit', 'energy', 'painkiller', 'meat', 'fish', 'mushroom']

interface InvSnapshot {
  slots: { weaponId: string | null; mag: number; att: string[] }[]
  activeSlot: number
  ammo: Record<string, number>
  heals: Record<string, number>
  grenades: number
  smokes: number
  molotovs: number
  flashes: number
  mines: number
  fuelcans: number
  pnv: boolean
  pnvCharge: number
  drones: number
  droneCharge: number
  vestLevel: number
  helmetLevel: number
  kills: number
  damage: number
  time: number
  shotsFired: number
  shotsHit: number
  headshots: number
}

export default function InventoryUI({ gameRef }: { gameRef: React.RefObject<Game | null> }) {
  const open = useGameStore(s => s.inventoryOpen)
  const [snap, setSnap] = useState<InvSnapshot | null>(null)

  useEffect(() => {
    if (!open) return
    // v15 БАГФИКС «прошлый инвентарь»: снапшот снимался только через
    // 150 мс после открытия — TAB рисовывал ДАННЫЕ прошлого открытия.
    // Теперь первый снимок — СИНХРОННО при открытии
    const take = () => {
      const g = gameRef.current
      if (!g) return
      const p = g.player
      setSnap({
        slots: p.inv.slots.map(s => ({ weaponId: s.weaponId, mag: s.mag, att: [...s.att] })),
        activeSlot: p.inv.activeSlot,
        ammo: { ...p.inv.ammo },
        heals: { ...p.inv.heals },
        grenades: p.inv.grenades,
        smokes: p.inv.smokes,
        molotovs: p.inv.molotovs,
        flashes: p.inv.flashes,
        mines: p.inv.mines,
        fuelcans: p.inv.fuelcans,
        pnv: p.inv.pnv,
        pnvCharge: Math.ceil(p.inv.pnvCharge),
        drones: p.inv.drones,
        droneCharge: Math.ceil(p.inv.droneCharge),
        vestLevel: p.inv.vestLevel,
        helmetLevel: p.inv.helmetLevel,
        kills: p.stats.kills,
        damage: Math.round(p.stats.damage),
        time: Math.floor(p.stats.survivedTime),
        shotsFired: p.stats.shotsFired,
        shotsHit: p.stats.shotsHit,
        headshots: p.stats.headshots,
      })
    }
    take()
    const iv = setInterval(take, 150)
    return () => clearInterval(iv)
  }, [open, gameRef])

  if (!open || !snap) return null

  const inv = snap
  const slotName = (i: number) => i === 0 ? '1 · ОСНОВНОЕ' : i === 1 ? '2 · ОСНОВНОЕ' : i === 2 ? '3 · ПИСТОЛЕТ' : '4 · БЛИЖНИЙ БОЙ'

  return (
    <div className="absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center pointer-events-auto font-mono">
      <div className="bg-neutral-900/95 border border-white/15 rounded-lg w-[720px] max-w-[95vw] max-h-[92vh] overflow-y-auto p-6 text-white">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold tracking-wider text-yellow-100">ИНВЕНТАРЬ</h2>
          <span className="text-xs text-white/50">TAB — ЗАКРЫТЬ</span>
        </div>

        {/* Оружие */}
        <div className="grid grid-cols-4 gap-2 mb-5">
          {inv.slots.map((s, i) => {
            const w = s.weaponId ? WEAPONS[s.weaponId] : null
            const active = inv.activeSlot === i
            return (
              <div key={i} className={`border rounded p-3 ${active ? 'border-yellow-400 bg-yellow-400/10' : 'border-white/15 bg-black/30'}`}>
                <div className="text-[10px] text-white/50 mb-1">{slotName(i)}</div>
                {w ? (
                  <>
                    <div className="text-sm font-bold">{w.name}</div>
                    {/* v25 «ЗЕНИТ»: бинокль — не оружие: вместо магазина/урона
                        строка оптики (раньше рисовал «0 / N 9мм» и «урон 0») */}
                    <div className="text-xs text-white/60 mt-1">
                      {w.cls === 'melee' || w.cls === 'binocular' ? '—' : `${s.mag} / ${inv.ammo[w.ammo ?? '9mm']}`}
                    </div>
                    <div className="text-[10px] text-white/40 mt-1">
                      {w.cls === 'melee' ? '' : w.cls === 'binocular' ? 'ОПТИКА ×10 · наблюдение' : w.cls === 'crossbow' ? 'урон 72 · болт · бесшумный · болты подбираются' : w.cls === 'flare' ? 'урон 45 · сигн. 26,5 · выстрел полкарты слышит · вызывает снабжение · 1 вызов за матч' : `урон ${w.damage} · ${w.ammo === '9mm' ? '9мм' : w.ammo === '45acp' ? '.45' : w.ammo === '556' ? '5.56' : w.ammo === '545' ? '5.45' : w.ammo === '762' ? '7.62' : w.ammo === '12g' ? '12к' : w.ammo === '939' ? '9х39' : w.ammo === 'rocket' ? 'ПГ-7В' : w.ammo === 'bolt' ? 'болт' : w.ammo === 'flare' ? 'сигн.' : '.300'}`}
                    </div>
                    {s.att.length > 0 && (
                      <div className="mt-1.5 space-y-0.5">
                        {s.att.map(a => (
                          <div key={a} className="text-[9px] text-cyan-200/85 bg-cyan-900/25 border border-cyan-400/20 rounded px-1 py-0.5">
                            {ATTACHMENTS[a as keyof typeof ATTACHMENTS]?.name ?? a}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-white/30">пусто</div>
                )}
              </div>
            )
          })}
        </div>

        <div className="grid grid-cols-2 gap-6">
          {/* Патроны */}
          <div>
            <h3 className="text-xs text-white/50 mb-2 tracking-widest">ПАТРОНЫ</h3>
            <div className="space-y-1">
              {AMMO_ORDER.map(a => (
                <div key={a} className={`flex justify-between text-sm px-2 py-1 rounded ${(inv.ammo[a] ?? 0) > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                  <span>{AMMO_NAMES[a]}</span>
                  <span className="font-bold">{inv.ammo[a] ?? 0}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Лечение */}
          <div>
            <h3 className="text-xs text-white/50 mb-2 tracking-widest">МЕДИКАМЕНТЫ</h3>
            <div className="space-y-1">
              {HEAL_ORDER.map(h => {
                const def = HEALS[h]
                const cnt = inv.heals[h] ?? 0
                const keyMap: Record<string, string> = { bandage: '7', firstaid: '8', medkit: '5', energy: '9', painkiller: '0', meat: 'T', fish: '6', mushroom: 'Y' }
                return (
                  <div key={h} className={`flex justify-between items-center text-sm px-2 py-1 rounded ${cnt > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                    <span>{def.name}{keyMap[h] ? <span className="text-white/40 text-[10px] ml-2">[{keyMap[h]}]</span> : null}</span>
                    <span className="font-bold">{cnt}</span>
                  </div>
                )
              })}
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.grenades > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Граната <span className="text-white/40 text-[10px] ml-2">[G]</span></span>
                <span className="font-bold">{inv.grenades}</span>
              </div>
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.smokes > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Дымовая граната <span className="text-white/40 text-[10px] ml-2">[H]</span></span>
                <span className="font-bold">{inv.smokes}</span>
              </div>
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.molotovs > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Коктейль Молотова <span className="text-white/40 text-[10px] ml-2">[J]</span></span>
                <span className="font-bold">{inv.molotovs}</span>
              </div>
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.flashes > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Светошумовая «ЗАРЯ» <span className="text-white/40 text-[10px] ml-2">[K]</span></span>
                <span className="font-bold">{inv.flashes}</span>
              </div>
              {/* v37 «ЗАПАДНЯ»: мина — расходник с постановкой */}
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.mines > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Мина «ЛЕПЕСТОК» <span className="text-white/40 text-[10px] ml-2">[B]</span></span>
                <span className="font-bold">{inv.mines}</span>
              </div>
              {/* v178 «ТОПЛИВО»: канистра — расходник заправки [G] */}
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.fuelcans > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Канистра 20 л <span className="text-white/40 text-[10px] ml-2">[G] у машины</span></span>
                <span className="font-bold">{inv.fuelcans}</span>
              </div>
              {/* v38 «СОВА»: экипировка — не расходник, только заряд */}
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.pnv ? 'bg-white/5' : 'opacity-30'}`}>
                <span>ПНВ «СОВА» <span className="text-white/40 text-[10px] ml-2">[N]</span></span>
                <span className={`font-bold ${inv.pnv ? (inv.pnvCharge > 15 ? 'text-green-300' : 'text-red-300') : ''}`}>
                  {inv.pnv ? `${inv.pnvCharge} с` : '—'}
                </span>
              </div>
              {/* v63 «ФИЛИН»: разведдрон — борт + остаток батареи */}
              <div className={`flex justify-between text-sm px-2 py-1 rounded ${inv.drones > 0 ? 'bg-white/5' : 'opacity-30'}`}>
                <span>Дрон «ФИЛИН» <span className="text-white/40 text-[10px] ml-2">[V]</span></span>
                <span className={`font-bold ${inv.drones > 0 ? (inv.droneCharge > 15 ? 'text-sky-300' : 'text-red-300') : ''}`}>
                  {inv.drones > 0 ? `${inv.drones} · ${inv.droneCharge} с` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Броня */}
        <div className="mt-5 flex gap-4">
          <div className="flex-1 border border-white/15 rounded p-3">
            <div className="text-[10px] text-white/50 mb-1">БРОНЕЖИЛЕТ</div>
            <div className={`text-sm font-bold ${inv.vestLevel > 0 ? 'text-cyan-300' : 'text-white/30'}`}>
              {inv.vestLevel > 0 ? `УРОВЕНЬ ${inv.vestLevel} (-${[0, 30, 40, 55][inv.vestLevel]}% урона)` : 'НЕТ'}
            </div>
          </div>
          <div className="flex-1 border border-white/15 rounded p-3">
            <div className="text-[10px] text-white/50 mb-1">ШЛЕМ</div>
            <div className={`text-sm font-bold ${inv.helmetLevel > 0 ? 'text-cyan-300' : 'text-white/30'}`}>
              {inv.helmetLevel > 0 ? `УРОВЕНЬ ${inv.helmetLevel} (-${[0, 30, 40, 55][inv.helmetLevel]}% в голову)` : 'НЕТ'}
            </div>
          </div>
        </div>

        {/* Статистика матча */}
        <div className="mt-5 pt-4 border-t border-white/10 flex gap-6 text-xs text-white/60 flex-wrap">
          <span>Убийств: <b className="text-white">{inv.kills}</b></span>
          <span>Урон: <b className="text-white">{inv.damage}</b></span>
          <span>Время: <b className="text-white">{Math.floor(inv.time / 60)}:{String(inv.time % 60).padStart(2, '0')}</b></span>
          <span>Точность: <b className="text-white">{inv.shotsFired > 0 ? Math.round(inv.shotsHit / inv.shotsFired * 100) : 0}%</b></span>
          <span>В голову: <b className="text-white">{inv.headshots}</b></span>
        </div>
      </div>
    </div>
  )
}
