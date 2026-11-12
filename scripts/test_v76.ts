// ============================================================
// v76 «ЦИКЛОН»: юнит-тесты времени суток и погоды.
// Headless (tsx), без DOM: daycycle — чистый модуль, погода —
// реальный WeatherSystem (THREE-объекты без канвасов).
//
// Проверяет:
//  A. ЗАМКНУТЫЙ ЦИКЛ ДНЯ: p=1.00 ≡ p=0.00 (палитра, солнце,
//     ночь), контракт БР [0..0.66] не тронут, рассвет существует
//     и монотонен, подписи dayPhaseLabel
//  B. ФРОНТАЛЬНАЯ ПОГОДА: детерминизм от зерна, каналы 0..1,
//     непрерывность (нет швов между блоками), бесконечность
//     свободного мира, физические корреляции (гроза=ливень,
//     туман без дождя), visibilityK/label
//  C. ИНТЕГРАЦИЯ: гейты в game.ts (модуль дня, rainSet,
//     cullDist каждый кадр), cloudMat в мире, HUD-чипы
// ============================================================

import * as fs from 'fs'
import * as THREE from 'three'
import {
  DAY_KEYS, dayStateAt, sunAngles, nightKAt, dayPhaseLabel,
  DAY_BR, DAY_LOOP, NIGHT,
} from '../src/lib/game/daycycle'
import { WeatherSystem } from '../src/lib/game/weather'

const read = (p: string) => fs.readFileSync(p, 'utf8')
const game = read('src/lib/game/game.ts')
const wsrc = read('src/lib/game/weather.ts')
const world = read('src/lib/game/world.ts')
const hud = read('src/components/game/HUD.tsx')
const audio = read('src/lib/game/audio.ts')

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ------------------------------------------------------------
// A. ЗАМКНУТЫЙ ЦИКЛ ДНЯ
// ------------------------------------------------------------
{
  const a = dayStateAt(0)
  const b = dayStateAt(1)
  const colEq = (x: THREE.Color, y: THREE.Color) =>
    Math.abs(x.r - y.r) < 1e-6 && Math.abs(x.g - y.g) < 1e-6 && Math.abs(x.b - y.b) < 1e-6
  check('A1 цикл замкнут: dayStateAt(1.00) ≡ dayStateAt(0.00) по всей палитре (top/bot/sun/ambient/disc/waterTint + sunI/ambI)',
    colEq(b.top, a.top) && colEq(b.bot, a.bot) && colEq(b.sun, a.sun)
    && colEq(b.ambSky, a.ambSky) && colEq(b.ambGround, a.ambGround)
    && colEq(b.disc, a.disc) && colEq(b.waterTint, a.waterTint)
    && Math.abs(b.sunI - a.sunI) < 1e-9 && Math.abs(b.ambI - a.ambI) < 1e-9)

  const sa = sunAngles(0), sb = sunAngles(1)
  const azEq = Math.abs((((sb.azim - sa.azim) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) < 1e-6
  check('A2 солнце тоже замкнуто: elev(1.00)=elev(0.00), азимут 7.263 ≡ 0.98 (mod 2π)',
    Math.abs(sb.elev - sa.elev) < 1e-9 && azEq,
    `elev ${sa.elev.toFixed(3)}→${sb.elev.toFixed(3)}, azim ${sa.azim.toFixed(3)}→${sb.azim.toFixed(3)}`)

  check('A3 ночь к рассвету гаснет: nightKAt(1.00)=0=nightKAt(0.00)',
    nightKAt(1) === 0 && nightKAt(0) === 0)
  check('A4 КОНТРАКТ БР: подъём ночи v33 не тронут (0.53=0, 0.66=1, держится 0.70=1)',
    nightKAt(0.53) === 0 && nightKAt(0.66) === 1 && nightKAt(0.70) === 1)

  check('A5 солнце под горизонтом в глухую ночь: elev(0.74)<−0.09, elev(0.84)≈−0.172',
    sunAngles(0.74).elev < -0.09 && Math.abs(sunAngles(0.84).elev - (-0.172)) < 1e-6,
    `elev(0.74)=${sunAngles(0.74).elev.toFixed(3)}`)

  const e90 = sunAngles(0.90).elev, e95 = sunAngles(0.95).elev, e100 = sunAngles(1).elev
  check('A6 рассвет монотонен и переходит в утро: elev(0.90)<elev(0.95)<elev(1.00)=0.66, к 0.95 солнце уже над горизонтом',
    e90 < e95 && e95 < e100 && Math.abs(e100 - 0.66) < 1e-9 && e95 > 0,
    `${e90.toFixed(2)} < ${e95.toFixed(2)} < ${e100.toFixed(2)}`)

  const lum = (p: number) => dayStateAt(p).bot.getHSL({ h: 0, s: 0, l: 0 }).l
  check('A7 небо светлеет к рассвету: яркость низа 0.92 < 0.97 < 1.00(=утро)',
    lum(0.92) < lum(0.97) && lum(0.97) < lum(1.00))

  const lbl = (p: number) => dayPhaseLabel(p)
  check('A8 подписи времени суток: УТРО/ДЕНЬ/ЗОЛОТОЙ ЧАС/ЗАКАТ/СУМЕРКИ/НОЧЬ/ПРЕДРАССВЕТ/РАССВЕТ',
    lbl(0.10) === 'УТРО' && lbl(0.30) === 'ДЕНЬ' && lbl(0.45) === 'ЗОЛОТОЙ ЧАС'
    && lbl(0.51) === 'ЗАКАТ' && lbl(0.57) === 'СУМЕРКИ' && lbl(0.70) === 'НОЧЬ'
    && lbl(0.85) === 'ПРЕДРАССВЕТ' && lbl(0.95) === 'РАССВЕТ',
    `0.1=${lbl(0.10)} 0.45=${lbl(0.45)} 0.85=${lbl(0.85)}`)

  const k0 = DAY_KEYS[0]!, kN = DAY_KEYS[DAY_KEYS.length - 1]!
  const keyEq = (x: number, y: number) => x === y
  check('A9 ключевой кадр t=1.00 ПОБАЙТОВО равен t=0.00 (все 10 полей DayKey)',
    keyEq(kN.t, 1) && keyEq(kN.top, k0.top) && keyEq(kN.bot, k0.bot)
    && keyEq(kN.sun, k0.sun) && keyEq(kN.sunI, k0.sunI) && keyEq(kN.ambSky, k0.ambSky)
    && keyEq(kN.ambGround, k0.ambGround) && keyEq(kN.ambI, k0.ambI)
    && keyEq(kN.disc, k0.disc) && keyEq(kN.waterTint, k0.waterTint))

  check('A10 расписание режимов: DAY_BR=630 (БР, как v29-v33), DAY_LOOP=480 (свободный круг)',
    DAY_BR === 630 && DAY_LOOP === 480)
}

// ------------------------------------------------------------
// B. ФРОНТАЛЬНАЯ ПОГОДА
// ------------------------------------------------------------
{
  const scene = new THREE.Scene()
  const mk = (seed: number) => { let s = seed % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647 }
  const w1 = new WeatherSystem(scene, 'high', mk(42), 'free')
  const w2 = new WeatherSystem(scene, 'high', mk(42), 'free')
  const w3 = new WeatherSystem(scene, 'high', mk(777), 'br')

  const same = (x: ReturnType<WeatherSystem['stateAt']>, y: ReturnType<WeatherSystem['stateAt']>) =>
    Math.abs(x.cloud - y.cloud) < 1e-12 && Math.abs(x.rain - y.rain) < 1e-12
    && Math.abs(x.storm - y.storm) < 1e-12 && Math.abs(x.fog - y.fog) < 1e-12
  check('B1 детерминизм: одно зерно → один график (t=0/100/500/1300)',
    [0, 100, 500, 1300].every(t => same(w1.stateAt(t), w2.stateAt(t))))

  let inRange = true
  for (let t = 0; t <= 2000; t += 25) {
    const s = w3.stateAt(t)
    if (s.cloud < 0 || s.cloud > 1 || s.rain < 0 || s.rain > 1
      || s.storm < 0 || s.storm > 1 || s.fog < 0 || s.fog > 1) { inRange = false; break }
  }
  check('B2 все каналы в [0..1] на сетке t=0..2000 (шаг 25)', inRange)

  let smooth = true
  for (let t = 0; t <= 960; t += 7) {
    const a = w1.stateAt(t), b = w1.stateAt(t + 0.5)
    if (Math.abs(a.rain - b.rain) > 0.02 || Math.abs(a.fog - b.fog) > 0.02
      || Math.abs(a.cloud - b.cloud) > 0.02 || Math.abs(a.storm - b.storm) > 0.02) { smooth = false; break }
  }
  check('B3 непрерывность: за 0.5 с погода меняется ≤0.02 (фронты без швов)', smooth)

  const sf = w1.stateAt(10000)
  check('B4 свободный мир бесконечен: t=10000 — значения в норме (не NaN)',
    Number.isFinite(sf.cloud) && Number.isFinite(sf.rain) && Number.isFinite(sf.storm) && Number.isFinite(sf.fog))

  // корреляции: перебираем блоки обоих систем, ищем типы фронтов
  let stormOK = true, fogOK = true, sawStorm = false, sawFog = false
  for (const w of [w1, w2, w3]) {
    const priv = w as unknown as { target: (i: number) => { cloud: number; rain: number; storm: number; fog: number } }
    for (let i = -1; i < 12; i++) {
      const s = priv.target(i)
      if (s.storm > 0.5) { sawStorm = true; if (!(s.rain > 0.7 && s.cloud > 0.9)) stormOK = false }
      if (s.fog > 0.7) { sawFog = true; if (s.rain > 0.05) fogOK = false }
    }
  }
  check('B5 физика фронтов: гроза всегда с ливнем и свинцовой облачностью', stormOK && sawStorm,
    sawStorm ? 'грозовые блоки встретились' : 'гроза не выпала ни разу')
  check('B6 физика фронтов: туман — всегда БЕЗ дождя', fogOK && sawFog,
    sawFog ? 'туманные блоки встретились' : 'туман не выпал ни разу')

  w1.cloudK = 0.2; w1.rainK = 0; w1.stormK = 0; w1.fogK = 1
  const visFull = w1.visibilityK
  w1.fogK = 0.3
  const visPart = w1.visibilityK
  check('B7 плавная видимость ИИ: fog=1 → 0.45 (контракт v15), fog=0.3 → 0.835',
    Math.abs(visFull - 0.45) < 1e-9 && Math.abs(visPart - 0.835) < 1e-9)

  w1.cloudK = 1; w1.rainK = 1; w1.stormK = 0; w1.fogK = 0
  const l1 = w1.label()
  w1.stormK = 0.9
  const l2 = w1.label()
  w1.stormK = 0; w1.rainK = 0.5
  const l3 = w1.label()
  w1.rainK = 0; w1.cloudK = 0.5
  const l4 = w1.label()
  w1.cloudK = 0.7
  const l5 = w1.label()
  w1.cloudK = 0.1
  const l6 = w1.label()
  w1.cloudK = 0.1; w1.fogK = 0.8
  const l7 = w1.label()
  check('B8 подписи погоды: ЛИВЕНЬ/ГРОЗА/ДОЖДЬ/ОБЛАЧНО/ПАСМУРНО/ЯСНО/ТУМАН',
    [l1, l2, l3, l4, l5, l6, l7].join('/') === 'ЛИВЕНЬ/ГРОЗА/ДОЖДЬ/ОБЛАЧНО/ПАСМУРНО/ЯСНО/ТУМАН',
    `${l1}/${l2}/${l3}/${l4}/${l5}/${l6}/${l7}`)

  w1.rainK = 0.2; w1.fogK = 0.6
  check('B9 совместимость геттеров: active при rainK>0.12, foggy при fogK>0.55',
    w1.active === true && w1.foggy === true)
  w1.rainK = 0.05; w1.fogK = 0.3
  check('B10 геттеры гаснут: active=false при rainK=0.05, foggy=false при fogK=0.3',
    w1.active === false && w1.foggy === false)

  check('B11 сетка дождя создаётся ВСЕГДА (4 объекта в сцене: штрихи+2 ленты+ветвь) — фронт может прийти позже',
    scene.children.length >= 8, `children=${scene.children.length}`)

  check('B12 молнии ТОЛЬКО в грозе: в коде гейт stormK > 0.55',
    /stormK > 0\.55/.test(wsrc))
  check('B13 интенсивность дождя = доля штрихов drawRange (без аллокаций)',
    /setDrawRange\(0, activeN \* 2\)/.test(wsrc))

  const up = w1.update(0.016, new THREE.Vector3(0, 5, 0), 300)
  check('B14 update() возвращает {flash, cloud, rain, storm, fog} — потребителям кадра',
    typeof up.flash === 'number' && typeof up.cloud === 'number' && typeof up.rain === 'number'
    && typeof up.storm === 'number' && typeof up.fog === 'number')
}

// ------------------------------------------------------------
// C. ИНТЕГРАЦИЯ В game.ts / world.ts / HUD / audio
// ------------------------------------------------------------
{
  check('C1 свободный мир: сутки по кругу DAY_LOOP (модуль), старт DAY_FREE_START',
    /DAY_FREE_START \+ this\.matchTime \/ DAY_LOOP\) % 1/.test(game))
  check('C2 БР: расписание 630 с НЕ тронуто (min(1, t/630))',
    /Math\.min\(1, this\.matchTime \/ 630\)/.test(game))
  check('C3 погода тикает с matchTime: weather.update(dt, cam, matchTime)',
    /this\.weather\.update\(dt, this\.camera\.position, this\.matchTime\)/.test(game))
  check('C4 солнце × погодный множитель каждый кадр (не спечён на старте)',
    /this\._sunBase \* day\.sunI \* this\._sunW/.test(game))
  check('C5 туман живёт в кадре: near/far от _fogBase по фронтам + cullDist ботов рядом',
    /this\.scene\.fog\.far = this\._fogBaseFar \* farM/.test(game)
      && /this\.bots\.cullDist = this\.scene\.fog\.far \* 0\.95/.test(game))
  check('C6 звук дождя: старт/стоп/громкость по интенсивности (rainSet)',
    /audio\.rainSet\(wres\.rain\)/.test(game) && /audio\.stopRain\(\)/.test(game)
      && /rainSet\(k: number\)/.test(audio))
  check('C7 облака перекрашиваются фронтом: cloudMat экспортирован из мира и гонится в кадре',
    /cloudMat: THREE\.MeshLambertMaterial/.test(world) && /clouds, cloudMat,/.test(world)
      && /this\.world\.cloudMat\.color\.setHex\(0xf6f8fa\)\.multiplyScalar\(cg\)/.test(game))
  check('C8 HUD: чипы времени суток и погоды (dayLabel/weatherLabel)',
    /hud\.dayLabel/.test(hud) && /hud\.weatherLabel/.test(hud)
      && /dayLabel: dayPhaseLabel\(this\._dayP\)/.test(game))
  check('C9 детект ботов: плавная видимость (visibilityK × ночь)',
    /this\.weather\.visibilityK \* nightVisionMul\(nk\)/.test(game))
  check('C10 ветер живой: анемометр/конусы по силе фронта (не бинарь)',
    /2\.6 \+ 4\.9 \* windy/.test(game) && /0\.45 \+ 0\.4 \* Math\.min\(1, this\.weather\.rainK \* 0\.8 \+ this\.weather\.stormK\)/.test(game))
  check('C11 ночь держится и гаснет: NIGHT.dawnFade=0.94, hold 0.74',
    NIGHT.dawnFade === 0.94)
}

console.log(`\n=== ИТОГ: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
