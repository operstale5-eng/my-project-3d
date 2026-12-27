// ============================================================
// Главное меню (лобби): как в видео — тёмный военный стиль
// ============================================================

'use client'

import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/gameStore'
import { DIFFICULTIES, CONTROLS_LIST, WEAPONS, ATTACHMENTS, rankFor, GAME_VERSION } from '@/lib/game/constants'
import CoopTab from './CoopTab'

export default function MainMenu({ onStart }: { onStart: (mode?: 'br' | 'free' | 'winter' | 'victory') => void }) {
  const stats = useGameStore(s => s.stats)
  const settings = useGameStore(s => s.settings)
  const setSettings = useGameStore(s => s.setSettings)
  const [nickname, setNickname] = useState(() => {
    try {
      if (typeof window !== 'undefined') return window.localStorage.getItem('br_nick') ?? 'ИГРОК'
    } catch { /* noop */ }
    return 'ИГРОК'
  })
  const [tab, setTab] = useState<'main' | 'controls' | 'settings' | 'coop' | 'online'>('main')

  useEffect(() => {
    try { window.localStorage.setItem('br_nick', nickname) } catch { /* noop */ }
  }, [nickname])

  const rank = rankFor(stats.xp)
  const rankPct = rank.next !== null
    ? Math.min(100, Math.round((stats.xp - rank.cur) / (rank.next - rank.cur) * 100))
    : 100

  // знаки различия: уголки за младшие звания, звёзды за старшие
  const chevrons = Math.min(3, Math.max(0, rank.index - 1))
  const stars = Math.max(0, rank.index - 6)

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
        <div className="text-xs text-white/50 tracking-[0.3em]">OFFLINE BATTLE ROYALE · {GAME_VERSION}</div>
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
                  onClick={() => onStart()}
                  className="group relative px-6 py-4 bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-black font-black text-xl rounded tracking-wider transition-all overflow-hidden"
                >
                  <span className="relative z-10">▶ НАЧАТЬ МАТЧ</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
                </button>

                {/* v75 «СВОБОДНЫЙ МИР»: прогулка по острову без зоны и ботов */}
                <button
                  onClick={() => onStart('free')}
                  className="group relative px-6 py-3 bg-black/60 hover:bg-black/40 active:bg-black/80 border border-emerald-400/40 hover:border-emerald-300/70 text-emerald-300 font-bold text-base rounded tracking-wider transition-all overflow-hidden"
                >
                  <span className="relative z-10">▲ СВОБОДНЫЙ МИР</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald-400/15 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
                </button>
                <div className="text-[10px] text-white/35 leading-snug -mt-1">
                  СВОБОДНЫЙ МИР: без зоны, ботов и самолёта — исследуй остров
                  (лут и транспорт работают, после гибели — возрождение в ЛУГОВОМ)
                </div>

                {/* v278 «ВЕРНИ КАК В v268» (репорт: «посмотри в 4 файл там мне
                    меню больше нравится сделай также это в версии v268»):
                    текст и подпись кнопки — точь-в-точь как в бандле v268
                    (сверено распаковкой resources.neu), скрин №4 юзера.
                    Режим v239 тот же — меняется только надпись */}
                <button
                  onClick={() => onStart('winter')}
                  className="group relative px-6 py-3 bg-black/60 hover:bg-black/40 active:bg-black/80 border border-sky-300/50 hover:border-sky-200/80 text-sky-200 font-bold text-base rounded tracking-wider transition-all overflow-hidden"
                >
                  <span className="relative z-10">❄ ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-sky-300/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
                </button>                {/* v290 «ЭВАКУАЦИЯ»: режим-просмотр кат-сцены победы —
                    вертолёт прилетает через 1:30 после входа (репорт v291) */}
                <button
                  onClick={() => onStart('victory')}
                  className="group relative px-6 py-3 bg-black/60 hover:bg-black/40 active:bg-black/80 border border-amber-300/50 hover:border-amber-200/80 text-amber-200 font-bold text-base rounded tracking-wider transition-all overflow-hidden"
                >
                  <span className="relative z-10">🚁 ЭВАКУАЦИЯ · КАТ-СЦЕНА</span>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-300/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
                </button>
                <div className="text-[10px] text-white/35 leading-snug -mt-1">
                  ЭВАКУАЦИЯ: свободный остров, через 1 мин 30 сек к тебе прилетает
                  вертолёт — SWAT-парень салютует, ты садишься, взлёт в даль
                  (эта же кат-сцена играет при ПОБЕДЕ в матче)
                </div>
                <div className="text-[10px] text-white/35 leading-snug -mt-1">
                  ЗИМА: тот же остров под снегом и льдом — море, озеро и пруды замёрзли,
                  машины скользят и оставляют колею, следы на снегу от вас и зверей
                </div>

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
                {/* v198/v196: кнопки КООП и ОНЛАЙН — были потеряны при пересборке v272+
                    (компоненты CoopTab/api-online оставались в коде, но вызов выпал).
                    Возвращены как в v271 по скриншоту юзера */}
                <div className="flex gap-2">
                  <button onClick={() => setTab('coop')} className="flex-1 py-2.5 rounded text-xs font-bold bg-black/40 border border-green-500/40 text-green-200/90 hover:border-green-400/70 transition-colors">
                    КООП (P2P)
                  </button>
                  <button onClick={() => setTab('online')} className="flex-1 py-2.5 rounded text-xs font-bold bg-black/40 border border-amber-500/40 text-amber-200/90 hover:border-amber-400/70 transition-colors">
                    ОНЛАЙН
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
                {/* v250 «ПРЯМОЙ ЭФИР» (возвращён в v277 — выпадал в v272-v276) */}
                <label className="block text-xs">
                  <span className="text-white/60">
                    ПРЯМОЙ ЭФИР (производительность): {(settings.perfOverlay ?? 1) === 0 ? 'ВЫКЛ' : (settings.perfOverlay ?? 0) === 1 ? 'КОМПАКТ' : 'ПОЛНЫЙ'}
                  </span>
                  <input type="range" min={0} max={2} step={1} value={settings.perfOverlay ?? 1}
                    onChange={e => setSettings({ perfOverlay: parseInt(e.target.value) as 0 | 1 | 2 })}
                    className="w-full mt-1 accent-yellow-500" />
                  <span className="block mt-0.5 text-white/35 text-[10px] leading-3">
                    FPS, длительность кадра, видеокарта/процессор в мс, вызовы рисования, треугольники, память — всё живьём, как прямой эфир
                  </span>
                </label>

                {/* v290 «ARENA BREAKOUT»: гранулярная графика — тени,
                    разрешение текстур, качество моделей, лимит FPS.
                    По умолчанию всё «КАК В v289» — игра не меняется */}
                <div className="pt-2 border-t border-white/10 space-y-3">
                  <span className="text-[11px] font-bold text-amber-200">ГРАФИКА · ARENA BREAKOUT</span>
                  <div className="text-[10px] text-white/35 leading-3">по умолчанию — как в v289, ничего не включено</div>
                  <label className="block text-xs">
                    <span className="text-white/60">Тени: {settings.shadows === 'off' ? 'ВЫКЛ' : 'ВКЛ (как обычно)'}</span>
                    <input type="range" min={0} max={1} step={1} value={settings.shadows === 'off' ? 0 : 1}
                      onChange={e => setSettings({ shadows: e.target.value === '0' ? 'off' : 'on' })}
                      className="w-full mt-1 accent-yellow-500" />
                    <span className="block mt-0.5 text-white/35 text-[10px] leading-3">
                      ВЫКЛ — самый большой прирост FPS на слабых картах (минус второй проход рендера)
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="text-white/60">Разрешение текстур: {settings.textureRes === 0.5 ? '50%' : settings.textureRes === 2 ? '200% (супер)' : '100% (обычное)'}</span>
                    <input type="range" min={0} max={2} step={1} value={settings.textureRes === 0.5 ? 0 : settings.textureRes === 2 ? 2 : 1}
                      onChange={e => setSettings({ textureRes: e.target.value === '0' ? 0.5 : e.target.value === '2' ? 2 : 1 })}
                      className="w-full mt-1 accent-yellow-500" />
                    <span className="block mt-0.5 text-white/35 text-[10px] leading-3">
                      50% — рендер в половинном разрешении (GPU-пикселей ×0.25); 200% — чёткость для мощных карт
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="text-white/60">Качество моделей: {settings.modelQuality === 'decimated' ? 'УПРОЩЁННЫЕ' : 'ПОЛНЫЕ (как обычно)'}</span>
                    <input type="range" min={0} max={1} step={1} value={settings.modelQuality === 'decimated' ? 0 : 1}
                      onChange={e => setSettings({ modelQuality: e.target.value === '0' ? 'decimated' : 'full' })}
                      className="w-full mt-1 accent-yellow-500" />
                    <span className="block mt-0.5 text-white/35 text-[10px] leading-3">
                      УПРОЩЁННЫЕ — LOD-варианты кустов/камней вместо сканов (меньше треугольников)
                    </span>
                  </label>
                  <label className="block text-xs">
                    <span className="text-white/60">Лимит FPS: {settings.fpsCap === 0 || !settings.fpsCap ? 'БЕЗ ЛИМИТА' : settings.fpsCap}</span>
                    <input type="range" min={0} max={3} step={1} value={settings.fpsCap === 30 ? 1 : settings.fpsCap === 60 ? 2 : settings.fpsCap === 120 ? 3 : 0}
                      onChange={e => setSettings({ fpsCap: ([0, 30, 60, 120] as const)[parseInt(e.target.value)] })}
                      className="w-full mt-1 accent-yellow-500" />
                    <span className="block mt-0.5 text-white/35 text-[10px] leading-3">
                      30 — ноутбуки без охлаждения, 60 — тихо и ровно, 120 — для мониторов 120 Гц+
                    </span>
                  </label>
                </div>
              </div>
            )}

            {tab === 'coop' && (
              <CoopTab onBack={() => setTab('main')} nick={nickname} />
            )}

            {tab === 'online' && (
              <OnlineTab onBack={() => setTab('main')} />
            )}
          </div>

          {/* Правая колонка — звание, статистика и арсенал */}
          <div className="flex-1 flex flex-col gap-4">
            {/* Звание + XP */}
            <div className="bg-black/40 border border-white/15 rounded-lg p-4">
              <div className="flex items-center gap-4">
                {/* знаки различия */}
                <div className="w-14 h-14 rounded bg-gradient-to-b from-yellow-600/25 to-yellow-900/20 border border-yellow-500/40 flex flex-col items-center justify-center shrink-0">
                  <div className="flex flex-col gap-[3px] items-center">
                    {chevrons > 0 && Array.from({ length: chevrons }).map((_, i) => (
                      <span key={i} className="text-yellow-400 text-[13px] leading-[9px]">▲</span>
                    ))}
                    {chevrons === 0 && stars === 0 && <span className="text-white/40 text-xl leading-5">·</span>}
                    {stars > 0 && <span className="text-yellow-300 text-[11px] leading-3">{'★'.repeat(Math.min(5, stars))}</span>}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-yellow-200 tracking-wider truncate">{rank.name}</div>
                  <div className="text-[10px] text-white/40 mb-1.5">{stats.xp} XP{rank.next !== null ? ` · до следующего: ${rank.next - stats.xp}` : ''}</div>
                  <div className="h-1.5 bg-white/10 rounded overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-yellow-500 to-yellow-300" style={{ width: `${rankPct}%` }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-black/40 border border-white/15 rounded-lg p-4">
              <div className="text-[11px] text-white/40 tracking-widest mb-3">СТАТИСТИКА (PILOT: {nickname.toUpperCase()})</div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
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
                  <div className="text-2xl font-bold text-red-300">{stats.headshots}</div>
                  <div className="text-[10px] text-white/40">В ГОЛОВУ</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-yellow-300">{stats.topKills}</div>
                  <div className="text-[10px] text-white/40">РЕКОРД</div>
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

            <div className="bg-black/40 border border-white/15 rounded-lg p-4">
              <div className="text-[11px] text-white/40 tracking-widest mb-3">МОДУЛИ ОРУЖИЯ</div>
              <div className="space-y-1.5 text-xs">
                {Object.values(ATTACHMENTS).map(a => (
                  <div key={a.id} className="flex justify-between gap-3 border-b border-white/5 pb-1">
                    <span className={a.tier === 'military' ? 'text-yellow-200' : a.tier === 'mid' ? 'text-blue-200' : 'text-white/80'}>{a.name}</span>
                    <span className="text-white/40 text-right">{a.desc}</span>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-white/35 mt-2">подбираются (F) и сами встают на совместимое оружие</div>
            </div>

            <div className="bg-black/40 border border-white/15 rounded-lg p-4 text-xs text-white/60 leading-relaxed">
              <span className="text-yellow-200 font-bold">Как играть: </span>
              прыгните с самолёта (F), приземлитесь в городе, соберите оружие, броню и модули (F).
              Оставайтесь внутри синего круга — вне его идёт урон. Z — лечь: точнее и незаметнее.
              G — граната, H — дым, J — коктейль Молотова (огненное пятно), B — мина «ЛЕПЕСТОК» (у ног),
              N — ПНВ «СОВА» (ночное зрение без демаскировки — батарея 90 с). Глушитель делает выстрелы
              почти неслышными для врагов. К концу матча СТЕМНЕЕТ: луна, звёзды, прожекторы тюрьмы —
              в темноте все видят хуже, а фонарик (L) освещает путь, но выдаёт вас. В некоторых
              матчах идёт дождь с грозой. После гибели можно наблюдать за боем. Последний выживший
              получает куриный ужин. Матч — ~7-9 минут: зона доходит до финальной точки,
              последние круги играются в сумерках.
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-6 py-2 text-[10px] text-white/30 flex justify-between">
        <span>ОФЛАЙН · ВСЁ СЧИТАЕТСЯ ЛОКАЛЬНО В БРАУЗЕРЕ</span>
        <span>ОРИГИНАЛЬНАЯ ИГРА В ЖАНРЕ BATTLE ROYALE</span>
      </footer>
    </div>
  )
}

// ============================================================
// v196 «ОНЛАЙН»: новости и карта локаций из /api/online.
// В десктоп-сборке Neutralino API отдаётся из ресурсов (офлайн),
// в вебе — с хостинга. При недоступности — тихий офлайн-фолбэк.
// Восстановлено из v271 (выпадало из меню в v272-v276).
// ============================================================
function OnlineTab({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<{
    version: string; released: string;
    news: { date: string; title: string; text: string }[];
    locations: { name: string; desc: string }[];
  } | null>(null)
  const [err, setErr] = useState(false)

  useEffect(() => {
    fetch('/api/online')
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() })
      .then(d => setData(d))
      .catch(() => setErr(true))
  }, [])

  return (
    <div className="bg-black/40 border border-amber-500/25 rounded-lg p-4 space-y-4">
      <div className="flex justify-between items-center">
        <span className="text-sm font-bold text-amber-200">ОНЛАЙН · НОВОСТИ И КАРТА</span>
        <button onClick={onBack} className="text-xs text-white/50 hover:text-white">← назад</button>
      </div>
      {err && (
        <div className="text-xs text-white/50 border border-white/10 rounded p-3">
          Нет связи с сервером новостей — игра полностью работает офлайн.
        </div>
      )}
      {data && (
        <>
          <div className="flex items-center gap-2 text-[11px] text-amber-300/90">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            версия {data.version} от {data.released}
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {data.news.map(n => (
              <div key={n.date + n.title} className="border border-white/10 rounded p-2.5">
                <div className="text-[10px] text-white/40">{n.date}</div>
                <div className="text-xs font-bold text-yellow-100">{n.title}</div>
                <div className="text-[11px] text-white/60 leading-relaxed mt-0.5">{n.text}</div>
              </div>
            ))}
          </div>
          <div>
            <div className="text-xs font-bold text-yellow-100 mb-1.5">ЛОКАЦИИ ОСТРОВА ({data.locations.length})</div>
            <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto pr-1">
              {data.locations.map(l => (
                <div key={l.name} className="flex justify-between gap-2 text-[11px] border border-white/10 rounded px-2 py-1.5">
                  <span className="font-bold text-white/80">{l.name}</span>
                  <span className="text-white/50 text-right">{l.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
