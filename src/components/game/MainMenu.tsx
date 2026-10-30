// ============================================================
// Главное меню (лобби): как в видео — тёмный военный стиль
// ============================================================

'use client'

import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/gameStore'
import { DIFFICULTIES, CONTROLS_LIST, WEAPONS } from '@/lib/game/constants'

export default function MainMenu({ onStart }: { onStart: () => void }) {
  const stats = useGameStore(s => s.stats)
  const settings = useGameStore(s => s.settings)
  const setSettings = useGameStore(s => s.setSettings)
  const [nickname, setNickname] = useState(() => {
    try {
      if (typeof window !== 'undefined') return window.localStorage.getItem('br_nick') ?? 'ИГРОК'
    } catch { /* noop */ }
    return 'ИГРОК'
  })
  const [tab, setTab] = useState<'main' | 'controls' | 'settings'>('main')

  useEffect(() => {
    try { window.localStorage.setItem('br_nick', nickname) } catch { /* noop */ }
  }, [nickname])

  return (
    <div className="min-h-screen w-full bg-neutral-950 text-white font-mono relative overflow-hidden flex flex-col">
      {/* фоновая графика: силеруэт солдата из простых фигур */}
      <div className="absolute inset-0 opacity-[0.35] pointer-events-none" aria-hidden>
        <div className="absolute right-[8%] bottom-0 w-[420px] h-[75vh]"
          style={{
            background: 'linear-gradient(to top, #1a1d16 0%, #242820 40%, #14161200 100%)',
            clipPath: 'polygon(35% 0, 65% 0, 72% 12%, 62% 18%, 95% 55%, 88% 100%, 12% 100%, 5% 55%, 38% 18%, 28% 12%)',
          }} />
        <div className="absolute right-[26%] bottom-[62vh] w-24 h-24 rounded-t-full bg-[#242820]"
          style={{ clipPath: 'circle(48% at 50% 60%)' }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse at 70% 80%, rgba(200,160,60,0.08), transparent 60%)',
        }} />
      </div>

      {/* верхняя полоса */}
      <header className="relative z-10 flex items-center justify-between px-6 py-3 border-b border-white/10">
        <div className="text-xs text-white/50 tracking-[0.3em]">OFFLINE BATTLE ROYALE · v6.0</div>
        <div className="text-xs text-white/50">
          <span className="text-green-400">●</span> ЛОКАЛЬНЫЙ РЕЖИМ · БЕЗ СЕТИ
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col justify-center px-8 md:px-16 max-w-6xl mx-auto w-full gap-8 py-8">
        {/* Заголовок */}
        <div>
          <h1 className="text-5xl md:text-6xl font-black tracking-tighter leading-none">
            <span className="text-neutral-100">СТАЛЬНОЙ</span>
            <br />
            <span className="text-yellow-500 drop-shadow-[0_2px_18px_rgba(220,160,30,0.35)]">РЕВЕРС</span>
          </h1>
          <p className="text-white/50 mt-2 text-sm tracking-[0.25em]">
            30 БОЙЦОВ. ОДИН ОСТРОВ. ОДИН ПОБЕДИТЕЛЬ.
          </p>
        </div>

        <div className="flex flex-col md:flex-row gap-10">
          {/* Левая колонка — кнопки */}
          <div className="w-full md:w-96 flex flex-col gap-3">
            <input
              value={nickname}
              onChange={e => setNickname(e.target.value.slice(0, 14))}
              className="bg-black/50 border border-white/20 rounded px-4 py-2.5 text-sm outline-none focus:border-yellow-500/60 placeholder:text-white/30"
              placeholder="Позывной"
              aria-label="Позывной игрока"
            />

            {tab === 'main' && (
              <>
                <button
                  onClick={onStart}
                  className="group relative px-6 py-4 bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-black font-black text-xl rounded tracking-wider transition-all overflow-hidden"
                >
                  <span className="relative z-10">▶ НАЧАТЬ МАТЧ</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
                </button>

                {/* сложность */}
                <div>
                  <div className="text-[11px] text-white/40 tracking-widest mb-1.5">СЛОЖНОСТЬ БОТОВ</div>
                  <div className="flex gap-2">
                    {DIFFICULTIES.map(d => (
                      <button
                        key={d.id}
                        onClick={() => setSettings({ difficulty: d.id })}
                        className={`flex-1 py-2 rounded text-xs font-bold border transition-colors ${settings.difficulty === d.id
                          ? 'bg-yellow-500/20 border-yellow-500 text-yellow-300'
                          : 'bg-black/40 border-white/15 text-white/60 hover:border-white/40'}`}
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* качество */}
                <div>
                  <div className="text-[11px] text-white/40 tracking-widest mb-1.5">ГРАФИКА</div>
                  <div className="flex gap-2">
                    {(['low', 'high', 'ultra'] as const).map(q => (
                      <button
                        key={q}
                        onClick={() => setSettings({ quality: q })}
                        className={`flex-1 py-2 rounded text-xs font-bold border transition-colors ${settings.quality === q
                          ? q === 'ultra'
                            ? 'bg-yellow-500/25 border-yellow-400 text-yellow-200 shadow-[0_0_14px_rgba(220,160,30,0.25)]'
                            : 'bg-yellow-500/20 border-yellow-500 text-yellow-300'
                          : 'bg-black/40 border-white/15 text-white/60 hover:border-white/40'}`}
                      >
                        {q === 'low' ? 'БЫСТРАЯ' : q === 'high' ? 'ВЫСОКАЯ' : 'УЛЬТРА'}
                      </button>
                    ))}
                  </div>
                  <div className="text-[10px] text-white/35 mt-1.5">
                    УЛЬТРА: ACES-кинематографичность, мягкие тени 4K, bloom-свечение, PBR-оружие, текстуры зданий, больше растительности
                  </div>
                </div>

                <div className="flex gap-2">
                  <button onClick={() => setTab('controls')} className="flex-1 py-2.5 rounded text-xs font-bold bg-black/40 border border-white/15 text-white/70 hover:border-white/40 transition-colors">
                    УПРАВЛЕНИЕ
                  </button>
                  <button onClick={() => setTab('settings')} className="flex-1 py-2.5 rounded text-xs font-bold bg-black/40 border border-white/15 text-white/70 hover:border-white/40 transition-colors">
                    НАСТРОЙКИ
                  </button>
                </div>
              </>
            )}

            {tab === 'controls' && (
              <div className="bg-black/40 border border-white/15 rounded-lg p-4">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-bold text-yellow-100">УПРАВЛЕНИЕ</span>
                  <button onClick={() => setTab('main')} className="text-xs text-white/50 hover:text-white">← назад</button>
                </div>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {CONTROLS_LIST.map(([k, v]) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="font-bold text-yellow-200/90 bg-white/5 px-2 py-0.5 rounded border border-white/10 min-w-[70px] text-center">{k}</span>
                      <span className="text-white/70">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <div className="bg-black/40 border border-white/15 rounded-lg p-4 space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-yellow-100">НАСТРОЙКИ</span>
                  <button onClick={() => setTab('main')} className="text-xs text-white/50 hover:text-white">← назад</button>
                </div>
                <label className="block text-xs">
                  <span className="text-white/60">Чувствительность мыши: {settings.sensitivity.toFixed(1)}</span>
                  <input type="range" min={0.3} max={3} step={0.1} value={settings.sensitivity}
                    onChange={e => setSettings({ sensitivity: parseFloat(e.target.value) })}
                    className="w-full mt-1 accent-yellow-500" />
                </label>
                <label className="block text-xs">
                  <span className="text-white/60">Поле зрения (FOV): {settings.fov}°</span>
                  <input type="range" min={60} max={100} step={1} value={settings.fov}
                    onChange={e => setSettings({ fov: parseInt(e.target.value) })}
                    className="w-full mt-1 accent-yellow-500" />
                </label>
                <label className="block text-xs">
                  <span className="text-white/60">Громкость: {Math.round(settings.volume * 100)}%</span>
                  <input type="range" min={0} max={1} step={0.05} value={settings.volume}
                    onChange={e => setSettings({ volume: parseFloat(e.target.value) })}
                    className="w-full mt-1 accent-yellow-500" />
                </label>
              </div>
            )}
          </div>

          {/* Правая колонка — статистика и арсенал */}
          <div className="flex-1 flex flex-col gap-4">
            <div className="bg-black/40 border border-white/15 rounded-lg p-4">
              <div className="text-[11px] text-white/40 tracking-widest mb-3">СТАТИСТИКА (PILOT: {nickname.toUpperCase()})</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div>
                  <div className="text-2xl font-bold text-yellow-300">{stats.matches}</div>
                  <div className="text-[10px] text-white/40">МАТЧЕЙ</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-yellow-300">{stats.wins}</div>
                  <div className="text-[10px] text-white/40">ПОБЕД</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-yellow-300">{stats.kills}</div>
                  <div className="text-[10px] text-white/40">УБИЙСТВ</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-yellow-300">{stats.bestPlace <= 30 ? '#' + stats.bestPlace : '—'}</div>
                  <div className="text-[10px] text-white/40">ЛУЧШЕЕ МЕСТО</div>
                </div>
              </div>
            </div>

            <div className="bg-black/40 border border-white/15 rounded-lg p-4">
              <div className="text-[11px] text-white/40 tracking-widest mb-3">АРСЕНАЛ</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                {Object.values(WEAPONS).filter(w => w.cls !== 'melee').map(w => (
                  <div key={w.id} className="flex justify-between border-b border-white/5 pb-1">
                    <span className={w.tier === 'military' ? 'text-yellow-200' : w.tier === 'mid' ? 'text-blue-200' : 'text-white/80'}>{w.name}</span>
                    <span className="text-white/40">{w.damage}</span>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-white/35 mt-2">число — урон в тело · жёлтым — военный лут</div>
            </div>

            <div className="bg-black/40 border border-white/15 rounded-lg p-4 text-xs text-white/60 leading-relaxed">
              <span className="text-yellow-200 font-bold">Как играть: </span>
              прыгните с самолёта (F), приземлитесь в городе, соберите оружие и броню (F).
              Оставайтесь внутри синего круга — вне его идёт урон. G — осколочная граната,
              H — дымовая завеса (укрытие от ботов). В некоторых матчах идёт дождь с грозой.
              После гибели можно наблюдать за боем до победителя. Последний выживший
              получает куриный ужин. Матч рассчитан на ~12-15 минут.
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-6 py-2 text-[10px] text-white/30 flex justify-between">
        <span>ОФЛАЙН · ВСЁ СЧИТАЕТСЯ ЛОКАЛЬНО В БРАУЗЕРЕ</span>
        <span>ОРГИНАЛЬНАЯ ИГРА В ЖАНРЕ BATTLE ROYALE</span>
      </footer>
    </div>
  )
}
