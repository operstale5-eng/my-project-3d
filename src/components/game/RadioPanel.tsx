'use client'
// v123 «ГОЛОСА ШТАБА» ×5: РАДИОПАНЕЛЬ — пять ИИ-агентов отряда.
// Num1 «Архивариус» (стратег), Num2 «Ландыш» (медик), Num3 «Филин»
// (разведчик), Num4 «Гроза» (сапёр), Num5 «Стриж» (пилот/водитель).
// v123-ФИКС КОНФЛИКТА КЛАВИШ: v122 висел на Digit1-3 — те же
// клавиши переключают СЛОТЫ ОРУЖИЯ (вызов агента дёргал ствол).
// Теперь Numpad1-5 (в играх — канон командного меню) + клики
// по кнопкам панели. Реплики генерирует /api/ai (glm-5.4) по
// живой игровой сводке; без сети — характерные заготовки.
// v128 «ЖИВОЙ ЭФИР»: штаб больше не молчит — агенты САМИ выходят
// в эфир по СОБЫТИЯМ матча (фраг = kills вырос, ранение = hp
// упал, финал = alive ≤ 3, скорость за рулём), событие дописы-
// вается в сводку — модель видит контекст. Плюс шапка «ЭФИР
// ШТАБА» с пульс-индикатором связи и глифы ролей на кнопках.
import { useCallback, useEffect, useRef, useState } from 'react'

type Role = 'strategist' | 'medic' | 'scout' | 'sapper' | 'pilot' | 'station' | 'sniper' | 'engineer'

interface AgentDef {
  code: string // KeyboardEvent.code
  label: string // подпись на кнопке
  role: Role
  name: string
  color: string
  glyph: string // v128: глиф роли на кнопке
  // офлайн-заготовки (сеть/модель недоступны)
  fallback: string[]
}

const AGENTS: AgentDef[] = [
  {
    code: 'Numpad1', label: 'Num1', role: 'strategist', name: 'АРХИВАРИУС', color: '#7fd4ff', glyph: '⌖',
    fallback: [
      'Держи высоту и смотри на азимут зоны. Внизу — только по необходимости.',
      'Патроны не бесконечны: два-три приоритетных врага — и отходим перебежками.',
      'Зона важнее фрага. Иди по краю, не по центру.',
    ],
  },
  {
    code: 'Numpad2', label: 'Num2', role: 'medic', name: 'ЛАНДЫШ', color: '#8affc1', glyph: '✚',
    fallback: [
      'Ты дырявый, командир. Аптечка — за укрытием, не на открытой.',
      'Здоровье важнее лута: ниже пятидесяти — лечись сразу.',
      'Не геройствуй на низкой крови — отойди, перевяжись, вернись.',
    ],
  },
  {
    code: 'Numpad3', label: 'Num3', role: 'scout', name: 'ФИЛИН', color: '#ffd479', glyph: '◈',
    fallback: [
      'Тишина подозрительная. Значит, кто-то ждёт за ближайшим углом.',
      'Слышу шаги на одиннадцать часов. Двинь вправо, посмотри.',
      'Лут рядом пахнет. Но и стволы рядом — решай быстро.',
    ],
  },
  {
    code: 'Numpad4', label: 'Num4', role: 'sapper', name: 'ГРОЗА', color: '#ff9d6f', glyph: '⚠',
    fallback: [
      'Мину ставь за укрытие и отходи на пять шагов. Не геройствуй.',
      'Гранату в комнату бросай от стены, рикошетом. Уши береги.',
      'В подземке не смей баловаться с зажигалкой у вентиляции. Шутка. Частично.',
    ],
  },
  {
    code: 'Numpad5', label: 'Num5', role: 'pilot', name: 'СТРИЖ', color: '#c9a7ff', glyph: '✈',
    fallback: [
      'За рулём ты слепой с боков. Я прикрою, но скорость сбрось.',
      'Держись низко у воды — там тебя радар хуже берёт.',
      'Прыжок с парашютом: купол раскрывай не ниже ста десяти метров.',
    ],
  },
  // v130 «ГОЛОС СТАНЦИИ»: автоинформатор подземки — объявления
  // в духе довоенного метро; сам выходит в эфир у тех-зала и при
  // выходе на поверхность (триггеры ниже)
  {
    code: 'Numpad6', label: 'Num6', role: 'station', name: 'ГОЛОС СТАНЦИИ', color: '#ffe08a', glyph: '⏏',
    fallback: [
      'Внимание! Технический зал. Не касайтесь оборудования — оно всё ещё под напряжением.',
      'Осторожно, двери закрываются. Следующая станция — «Техническая». Соберитесь с духом.',
      'При выходе из подземки проверьте снаряжение. Наземная обстановка — неблагоприятная.',
    ],
  },
  // v159 «МНОГО АГЕНТОВ»: +2 специалиста в эфир штаба
  {
    code: 'Numpad7', label: 'Num7', role: 'sniper', name: 'КУКУШКА', color: '#ff7b7b', glyph: '✜',
    fallback: [
      'Дальнобойный ствол — на крышу. Но помни: чердак — тоже позиция, и тебя там видно.',
      'Ветер слева. Поправка на полкорпуса. Выдыхай и жми.',
      'Не стреляй с одного места дважды. Смена позиции — жизнь снайпера.',
    ],
  },
  {
    code: 'Numpad8', label: 'Num8', role: 'engineer', name: 'МАСТЕР-КЛАСС', color: '#9be0ff', glyph: '⚙',
    fallback: [
      'Ремонт — только в укрытии. На открытой дороге ты мишень, а не механик.',
      'Слышал гул турбины? Это не ветер. Проверь высоковольтную.',
      'Апгрейд ствола подождёт до спокойной минуты. Сначала — живым добраться.',
    ],
  },
]

interface RadioLine {
  role: Role
  name: string
  color: string
  text: string
  model?: string
  at: number
}

// v128: эфир по событию — агент + доп-контекст для модели
interface RadioTrigger {
  role: Role
  hint: string
}

// v128: порог тишины — между автотрансляциями минимум 90 с,
// чтобы эфир не спамил на каждый тик
const SILENCE_MS = 90_000

/** v128: числа из сводки GameShell (см. getSituation) */
function parseHud(raw: string) {
  if (!raw) return null
  const num = (re: RegExp) => {
    const m = raw.match(re)
    return m ? parseFloat(m[1]) : 0
  }
  return {
    kills: num(/убито: (\d+)/),
    hp: num(/здоровье (\d+)/),
    speedKmh: num(/скорость (\d+)/),
    driving: /за рулём/.test(raw),
    alive: num(/в живых ещё (\d+)/),
    // v129: игрок в подземном городе (подсказка лифта в сводке)
    underground: /подземн/.test(raw),
    // v130: детализация подземки — тех-зал (координаты из сводки)
    techHall: /тех-зал/.test(raw),
  }
}

type Hud = NonNullable<ReturnType<typeof parseHud>>

/** v128: сравнили прошлый и текущий HUD → событие матча */
function pickRadioTrigger(prev: Hud | null, now: Hud): RadioTrigger | null {
  // v129 «ГОЛОС ПОДЗЕМКИ»: игрок спустился в подземный город —
  // ГРОЗА (сапёр, его стихия — коммуникации) встречает по рации
  if (now.underground && (prev === null || !prev.underground)) {
    return { role: 'sapper', hint: 'Игрок только что спустился на лифте в подземный город (станции метро, тех-зал, боты-сторожи) — поприветствуй, предупреди об опасностях подземки и намекни на лут' }
  }
  // v130 «ГОЛОС СТАНЦИИ»: тех-зал — автоинформатор объявляет
  // опасность оборудования (генераторы, военный лут)
  if (now.techHall && (prev === null || !prev.techHall)) {
    return { role: 'station', hint: 'Игрок вошёл в тех-зал подземного города (генераторы, ящики с военным лутом, боты-сторожи рядом) — сделай объявление в стиле метро о технической опасности и луте' }
  }
  // v130: игрок выбрался ИЗ подземки на поверхность — станция
  // напутствует (солнце/зона/стрельба наверху)
  if (prev !== null && prev.underground && !now.underground) {
    return { role: 'station', hint: 'Игрок только что поднялся на лифте из подземного города на поверхность (открытый остров, зона сжатия, перестрелки) — напутствуй его в стиле объявления метро при выходе' }
  }
  // финал: осталось ≤3 бойцов (впервые)
  if (now.alive > 0 && now.alive <= 3 && (prev === null || prev.alive > 3)) {
    return { role: 'strategist', hint: 'Осталось меньше четырёх бойцов, финал близко — обобщи тактику последних метров' }
  }
  // фраг: счёт вырос
  if (prev !== null && now.kills > prev.kills) {
    return { role: 'scout', hint: `Игрок только что уничтожил противника (фрагов за матч: ${now.kills}) — прокомментируй фраг и предупреди о следующем` }
  }
  // ранение: hp просел на 20+ за тик опроса
  if (prev !== null && now.hp < prev.hp - 20 && now.hp > 0) {
    return { role: 'medic', hint: `Игрок получил тяжёлое ранение, здоровье упало до ${now.hp} — требуй укрытие и лечение` }
  }
  // лихачество за рулём
  if (now.driving && now.speedKmh > 80) {
    return { role: 'pilot', hint: `Игрок ведёт машину на скорости ${Math.round(now.speedKmh)} км/ч — прокомментируй езду` }
  }
  return null
}

export default function RadioPanel(props: {
  getSituation: () => string
  active: boolean
}) {
  const [lines, setLines] = useState<RadioLine[]>([])
  const [busy, setBusy] = useState<Role | null>(null)
  const idRef = useRef(0)
  const cacheRef = useRef<Map<Role, string>>(new Map())
  const activeRef = useRef(props.active)
  activeRef.current = props.active
  // v128: автотрансляции — прошлый снимок HUD + время последней
  const prevHudRef = useRef<Hud | null>(null)
  const lastAutoRef = useRef(0)
  // v130-ФИКС «ПОГЛОЩЁННОЕ СОБЫТИЕ»: событие, выпавшее на окно
  // тишины, копится здесь и выйдет в эфир при его истечении
  const pendingRef = useRef<RadioTrigger | null>(null)
  // гейт «первый снимок после старта — не событие» (десант/спавн)
  const primedRef = useRef(false)

  const call = useCallback(async (a: AgentDef, hint?: string) => {
    if (busy) return
    setBusy(a.role)
    const situation = hint ? `${props.getSituation()}; Событие: ${hint}` : props.getSituation()
    let text = ''
    let model: string | undefined
    try {
      const r = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: a.role, situation }),
      })
      const j = await r.json()
      if (j?.ok && j.text) { text = j.text; model = j.model }
    } catch { /* сеть недоступна — заготовка ниже */ }
    if (!text) {
      const fb = a.fallback
      text = cacheRef.current.get(a.role) ?? fb[0]
      const idx = fb.indexOf(text)
      cacheRef.current.set(a.role, fb[(idx + 1) % fb.length])
    }
    idRef.current += 1
    const line: RadioLine = { role: a.role, name: a.name, color: a.color, text, model, at: idRef.current }
    setLines(prev => [...prev.slice(-2), line])
    setBusy(null)
  }, [busy, props])

  // v128 «ЖИВОЙ ЭФИР»: раз в 2 с опрашиваем сводку — по СОБЫТИЮ
  // (фраг/ранение/финал/скорость/подземка) штаб сам выходит в эфир
  // тем же API; между автотрансляциями минимум 90 с тишины.
  // v129: ПЕРВАЯ автотрансляция — сразу (без тишины): встреча
  // игрока в подземке не должна ждать полторы минуты.
  // v130-ФИКС «ПОГЛОЩЁННОЕ СОБЫТИЕ»: одноразовый триггер (переход
  // underground/techHall true/false), выпавший на окно тишины,
  // терялся НАВСЕГДА (переход уже случился — повторно не срабо-
  // тает; живой тест: тех-зал через 10 с после спуска молчал).
  // Теперь такое событие копится в pendingRef и выходит в эфир,
  // как только тишина истечёт
  useEffect(() => {
    const iv = setInterval(() => {
      if (!activeRef.current) return
      const nowHud = parseHud(props.getSituation())
      if (!nowHud) return
      const prevHud = prevHudRef.current
      prevHudRef.current = nowHud
      if (!primedRef.current) { primedRef.current = true; return }
      const now = performance.now()
      const firstEver = lastAutoRef.current === 0
      if (!firstEver && now - lastAutoRef.current < SILENCE_MS) {
        // эфир занят: свежее событие — в очередь (последнее важнее)
        const held = pickRadioTrigger(prevHud, nowHud)
        if (held) pendingRef.current = held
        return
      }
      // эфир свободен: сперва отложенное, потом свежее
      const trig = pendingRef.current ?? pickRadioTrigger(prevHud, nowHud)
      pendingRef.current = null
      if (!trig) return
      const a = AGENTS.find(x => x.role === trig.role)
      if (!a) return
      lastAutoRef.current = now
      call(a, trig.hint)
    }, 2000)
    return () => clearInterval(iv)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // v123: клавиши Numpad1-5 слушает САМА панель (живёт только в
  // матче) — GameShell больше не занимается рацией, конфликт со
  // слотами оружия (Digit1-4) исключён конструктивно
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat) return
      const a = AGENTS.find(x => x.code === e.code)
      if (!a || !activeRef.current) return
      e.preventDefault()
      call(a)
    }
    window.addEventListener('keydown', kd)
    return () => window.removeEventListener('keydown', kd)
  }, [call])

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex flex-col items-center gap-1 px-3">
      {lines.map(l => (
        <div
          key={l.at}
          className="pointer-events-auto max-w-[92vw] rounded-md border px-3 py-1.5 text-[12px] leading-snug backdrop-blur-sm sm:text-sm"
          style={{
            borderColor: l.color + '55',
            background: 'rgba(8,12,18,0.72)',
            color: '#e8eef5',
            textShadow: '0 1px 2px #000',
          }}
        >
          <span className="font-bold tracking-wide" style={{ color: l.color }}>
            ▸ {l.name}:
          </span>{' '}
          {l.text}
          {l.model ? (
            <span className="ml-2 opacity-45" style={{ fontSize: '10px' }}>{l.model}</span>
          ) : null}
        </div>
      ))}
      {/* v128: шапка «ЭФИР ШТАБА» с пульс-индикатором связи */}
      <div className="pointer-events-none flex items-center gap-1.5 rounded border border-white/10 bg-black/40 px-2 py-0.5 backdrop-blur-sm">
        <span
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: '#7fd4ff', boxShadow: '0 0 6px #7fd4ff', animation: 'radioPulse 1.6s ease-in-out infinite' }}
        />
        <span className="text-[9px] font-bold tracking-[0.25em] text-white/70">ЭФИР ШТАБА</span>
      </div>
      <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5 opacity-80">
        {AGENTS.map(a => (
          <button
            key={a.role}
            onClick={() => { if (props.active) call(a) }}
            className="rounded border px-2 py-0.5 text-[10px] font-bold tracking-wider backdrop-blur-sm transition-colors sm:text-[11px]"
            style={{
              borderColor: a.color + '44',
              color: a.color,
              background: 'rgba(8,12,18,0.6)',
            }}
            title={`Вызвать по рации: ${a.name} (${a.label})`}
          >
            {busy === a.role ? '· · ·' : `${a.glyph} ${a.label} ${a.name}`}
          </button>
        ))}
      </div>
      {/* v128: CSS-пульс индикатора (единственный на страницу) */}
      <style>{`@keyframes radioPulse { 0%,100% { opacity: 1 } 50% { opacity: 0.25 } }`}</style>
    </div>
  )
}
