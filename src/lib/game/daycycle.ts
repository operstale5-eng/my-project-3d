// ============================================================
// v29 «ЗАКАТ»: цикл дня. Солнце едет по небу за время матча
// (утро → день → золотой час → закат): направление света и
// теней, цвет/интенсивность солнца и ambient, палитра неба,
// тон солнечного диска, отражение неба в воде.
// Модуль ЧИСТЫЙ (без DOM/сцены) — юнит-тестируется headless;
// game.ts применяет состояние к свету/небу каждый кадр.
//
// v33 «НОЧНАЯ СМЕНА»: день СЖАТ под реальную длину матча —
// зона схлопывается на ~430 с, поэтому закат теперь p=0.50
// (315 с), а ПОЛНАЯ НОЧЬ — с p=0.66 (416 с): последние круги
// зоны проходят В ТЕМНОТЕ (фонарик, прожекторы, маяк, луна).
// Солнце уходит ПОД горизонт, главным источником света
// становится ЛУНА (вечерняя — поднимается на западе, где
// сел и солнце: передача света без «скачка» через зенит).
// Звёзды/фонари/лучи разгораются по nightK (0.53→0.66).
//
// v76 «ЦИКЛОН»: цикл ЗАМКНУТ — за полной ночью (0.62..0.80)
// следуют ПРЕДРАССВЕТ и РАССВЕТ (0.80..1.00), а ключ p=1.00
// ТОЧНО равен p=0.00 (утро): в СВОБОДНОМ МИРЕ сутки ходят
// по кругу (DAY_LOOP), в БР расписание [0..0.66] не изменилось
// вовсе (эндшпиль в темноте — контракт игры); затянувшийся
// матч до ~505 с встречает рассвет — красиво и честно.
// ============================================================

import * as THREE from 'three'

export interface DayKey {
  t: number            // прогресс 0..1
  top: number          // верх неба
  bot: number          // низ неба (и цвет тумана/фона)
  sun: number          // цвет солнечного света
  sunI: number         // интенсивность солнца (множитель)
  ambSky: number       // цвет неба hemisphere-ambient
  ambGround: number    // цвет земли hemisphere-ambient
  ambI: number         // интенсивность ambient (множитель)
  disc: number         // тон солнечного диска
  waterTint: number    // отражение неба в воде (френель)
}

// ключевые кадры: утро → полдень → золотой час → закат →
// сумерки → НОЧЬ (v33: ночь — с p=0.62, дальше до конца матча)
// (цвета в srgb-хексах; THREE конвертирует в линейное — сравнивать
// «теплоту» надо по линейным значениям, R заката СТРОГО выше дня)
export const DAY_KEYS: DayKey[] = [
  { t: 0.00, top: 0x6aa0d4, bot: 0xe4ddd6, sun: 0xfff2dd, sunI: 1.00, ambSky: 0xdfeaf2, ambGround: 0x6b7a5a, ambI: 1.00, disc: 0xfff6dc, waterTint: 0x7b94b8 },
  { t: 0.30, top: 0x4f88c8, bot: 0xd6e2e6, sun: 0xffedc4, sunI: 1.05, ambSky: 0xdce8f0, ambGround: 0x6f7d5c, ambI: 1.00, disc: 0xfff2cc, waterTint: 0x6b8fb8 },
  { t: 0.42, top: 0x3f5e96, bot: 0xe8b57e, sun: 0xffc27a, sunI: 0.82, ambSky: 0xd8ccc4, ambGround: 0x6a6252, ambI: 0.90, disc: 0xffd9a0, waterTint: 0xc09878 },
  { t: 0.50, top: 0x27335c, bot: 0xf08a58, sun: 0xff8b48, sunI: 0.52, ambSky: 0xa9b0cc, ambGround: 0x55524a, ambI: 0.72, disc: 0xffb070, waterTint: 0xb87a5e },
  // v33: тлеющие сумерки — солнце под горизонтом, свет остывает
  { t: 0.53, top: 0x212e53, bot: 0xb2694b, sun: 0xe1af99, sunI: 0.44, ambSky: 0x99a2c2, ambGround: 0x474641, ambI: 0.64, disc: 0xefccb2, waterTint: 0x765d5d },
  { t: 0.56, top: 0x1c2a4a, bot: 0x74483e, sun: 0xc4d4ea, sunI: 0.36, ambSky: 0x8a94b8, ambGround: 0x3a3a38, ambI: 0.56, disc: 0xdfe8f4, waterTint: 0x35405c },
  // v33: полная ночь — глубокая синева, свет = луна (прохладный)
  // v166 «НАСТОЯЩАЯ НОЧЬ»: жалоба «ночь выглядит как день» —
  // палитра была слишком светлой (замер: ночь ярче только в 1.8×
  // дня; в реальных играх 4-6×). Ужимаем небо/эмбиент/солнце
  // примерно вдвое: 0x0a1226→0x050a18, ambI 0.44→0.26, sunI 0.20→0.12
  { t: 0.62, top: 0x050a18, bot: 0x0a101d, sun: 0x7e94bc, sunI: 0.12, ambSky: 0x46546e, ambGround: 0x1c201e, ambI: 0.26, disc: 0xd8e6f8, waterTint: 0x101a2c },
  // v76 «ЦИКЛОН»: глухая полночь (было t=1.00) — держим до 0.74,
  // затем НЕБО НАЧИНАЕТ СВЕТЛЕТЬ: 0.80 — астрономический
  // рассвет (глубокая синева), 0.88 — гражданский (пурпур зари
  // над морем), 0.97 — тёплый краешек у горизонта, 1.00 = 0.00
  { t: 0.74, top: 0x040813, bot: 0x090f1a, sun: 0x7890b8, sunI: 0.11, ambSky: 0x404e66, ambGround: 0x1a1e1c, ambI: 0.24, disc: 0xd0e0f4, waterTint: 0x0e1726 },
  { t: 0.84, top: 0x081020, bot: 0x141f34, sun: 0x8ea4c6, sunI: 0.14, ambSky: 0x525f7c, ambGround: 0x20241f, ambI: 0.28, disc: 0xd4e2f0, waterTint: 0x121b2c },
  { t: 0.92, top: 0x1e2e52, bot: 0x64485a, sun: 0xb4bcd0, sunI: 0.26, ambSky: 0x7c88a8, ambGround: 0x3a403c, ambI: 0.54, disc: 0xe8d8c8, waterTint: 0x2c3450 },
  { t: 0.97, top: 0x3a5a8c, bot: 0xb08a68, sun: 0xe8c8a0, sunI: 0.44, ambSky: 0xa4b4cc, ambGround: 0x565c4c, ambI: 0.74, disc: 0xffe0b0, waterTint: 0x8a7264 },
  // v76: p=1.00 — ПОБАЙТОВО равен p=0.00 (утро): цикл замкнут,
  // рассвет упирается в тот же ключ, с которого начинался день
  { t: 1.00, top: 0x6aa0d4, bot: 0xe4ddd6, sun: 0xfff2dd, sunI: 1.00, ambSky: 0xdfeaf2, ambGround: 0x6b7a5a, ambI: 1.00, disc: 0xfff6dc, waterTint: 0x7b94b8 },
]

// ------------------------------------------------------------
// v33 «НОЧНАЯ СМЕНА»: параметры ночи (в одном месте —
// тесты и game.ts читают отсюда)
// ------------------------------------------------------------
export const NIGHT = {
  duskStart: 0.53,   // солнце село (p=0.50), ночь опускается
  full: 0.66,        // полная ночь (416 с матча — финальные круги)
  visionMul: 0.45,   // зрение ботов в полной ночи (как в тумане)
  flashDemask: 1.55, // включённый фонарик демаскирует игрока
  flashOn: 0.25,     // порог nightK: фонарик уже «виден» ботам
  // v35 «ИСКАТЕЛЬ»: прожектор пикапа «БАРС» демаскирует СИЛЬНЕЕ
  // фонарика — светит далеко и ярко (1600 кд конусом с крыши)
  spotDemask: 1.75,
  // v76 «ЦИКЛОН»: ночь держится до 0.74, гаснет к рассвету
  // (0.74→0.94): звёзды/луна/фонари ДОЛЖНЫ угаснуть к утру —
  // рассвет без «фантомной» луны в небе
  dawnFade: 0.94,
}

// ------------------------------------------------------------
// v76 «ЦИКЛОН»: расписание суток по режимам.
//  БР: 630 с, путь ОДНОСТОРОННИЙ (утро→ночь; матч кончается
//      раньше петли), [0..0.66] — расписание v33 БЕЗ ИЗМЕНЕНИЙ
//  СВОБОДНЫЙ МИР: полный круг каждые 480 с — за 8 минут игрок
//      проживает утро, полдень, закат, ночь и РАССВЕТ; старт
//      чуть после рассвета (p=0.05): самое приветливое светлое
// ------------------------------------------------------------
export const DAY_BR = 630
export const DAY_LOOP = 480
export const DAY_FREE_START = 0.05

/** v76: время суток словами — для HUD (свободный мир без зоны
 * особенно: «УТРО · ЯСНО» вместо плашки зоны) */
export function dayPhaseLabel(p: number): string {
  const pc = Math.max(0, Math.min(1, p))
  if (pc < 0.18) return 'УТРО'
  if (pc < 0.40) return 'ДЕНЬ'
  if (pc < 0.50) return 'ЗОЛОТОЙ ЧАС'
  if (pc < 0.53) return 'ЗАКАТ'
  if (pc < 0.62) return 'СУМЕРКИ'
  if (pc < 0.80) return 'НОЧЬ'
  if (pc < 0.88) return 'ПРЕДРАССВЕТ'
  return 'РАССВЕТ'
}

export interface DayState {
  sunDir: THREE.Vector3   // направление НА главный свет (солнце, ночью — луна)
  /** v33: ВЫСОТА солнца (рад, может быть <0 — под горизонтом);
  * для видимости диска, не для света */
  sunElev: number
  /** v33: солнце БЕЗ лунной передачи — позиция диска на небе */
  sunRawDir: THREE.Vector3
  top: THREE.Color
  bot: THREE.Color
  sun: THREE.Color
  sunI: number
  ambSky: THREE.Color
  ambGround: THREE.Color
  ambI: number
  disc: THREE.Color
  waterTint: THREE.Color
  /** v33: 0 днём → 1 в полной ночи (звёзды/луна/фонари) */
  nightK: number
  /** v33: направление НА луну (вечерняя — на западе) */
  moonDir: THREE.Vector3
}

const _ca = new THREE.Color()
const _cb = new THREE.Color()

function lerpHex(a: number, b: number, k: number, out: THREE.Color): THREE.Color {
  _ca.setHex(a, THREE.SRGBColorSpace)
  _cb.setHex(b, THREE.SRGBColorSpace)
  return out.copy(_ca).lerp(_cb, k)
}

/** предвыделенное состояние (для кадрового цикла — без new) */
export function mkDayState(): DayState {
  return {
    sunDir: new THREE.Vector3(),
    top: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(),
    ambSky: new THREE.Color(), ambGround: new THREE.Color(),
    disc: new THREE.Color(), waterTint: new THREE.Color(),
    sunI: 1, ambI: 1,
    nightK: 0, sunElev: 0.5,
    sunRawDir: new THREE.Vector3(),
    moonDir: new THREE.Vector3(1, 0.3, 0.4).normalize(),
  }
}

/** высота/азимут солнца на прогрессе p (север = +Z, восток = +X).
 * v33: кульминация на p=0.30 (189 с), закат p=0.50 (315 с),
 * после — солнце уходит ПОД горизонт (к p=1 → −17°)
 * v76 «ЦИКЛОН»: до p=0.84 формула v33 НЕ ТРОНУТА; после —
 * рассвет: солнце поднимается с −0.172 до высоты утра (0.66),
 * а азимут доворачивается 3.85 → 7.26 (≡0.98, восток): рассвет
 * встаёт там же, где и утро p=0 — цикл замкнут без шва */
export function sunAngles(p: number): { elev: number; azim: number } {
  const pc = Math.max(0, Math.min(1, p))
  let elev: number
  if (pc < 0.3) {
    elev = 0.66 + (0.84 - 0.66) * (pc / 0.3)
  } else if (pc <= 0.5) {
    elev = 0.84 - (0.84 - 0.10) * ((pc - 0.3) / 0.2)
  } else if (pc <= 0.84) {
    elev = 0.10 - 0.40 * ((pc - 0.5) / 0.5)
  } else {
    // v76: рассвет — от положения в глухую ночь (−0.172) вверх
    // к высоте утра (+0.66), с плавным разгоном (smoothstep)
    const k = (pc - 0.84) / 0.16
    const s = k * k * (3 - 2 * k)
    elev = -0.172 + 0.832 * s
  }
  // азимут: утро ~56° (восток-юг) → закат ~221° (запад-юг);
  // v76: после 0.55 доворот через ночь к рассвету — 0.98+2π
  // (ТОЧНО утренний азимут: восход опять на востоке, шов цикла
  // закрыт математически, без хардкода)
  let azim: number
  if (pc <= 0.55) {
    azim = 0.98 + (3.85 - 0.98) * (pc / 0.55)
  } else {
    const k = (pc - 0.55) / 0.45
    const s = k * k * (3 - 2 * k)
    azim = 3.85 + (0.98 + Math.PI * 2 - 3.85) * s
  }
  return { elev, azim }
}

/** v33: 0 днём → 1 в полной ночи (smoothstep duskStart→full);
 * v76 «ЦИКЛОН»: ночь ДЕРЖИТСЯ до 0.74 и ГАСНЕТ к рассвету
 * (0.74→0.94): звёзды сходят, луна садится, фонари остывают */
export function nightKAt(p: number): number {
  const pc = Math.max(0, Math.min(1, p))
  if (pc <= NIGHT.duskStart) return 0
  if (pc <= NIGHT.full) {
    const k = (pc - NIGHT.duskStart) / (NIGHT.full - NIGHT.duskStart)
    return k * k * (3 - 2 * k)
  }
  if (pc <= 0.74) return 1
  if (pc >= NIGHT.dawnFade) return 0
  // v76: гасим ночь к рассвету — тем же smoothstep в обратную
  const k = (pc - 0.74) / (NIGHT.dawnFade - 0.74)
  return 1 - k * k * (3 - 2 * k)
}

/** v78 «СИЯНИЕ»: северное сияние — своя волна, НЕ nightK:
 * разгорается ПОЗЖЕ сумерек (нужна глухая ночь), держится до
 * 0.78 и гаснет РАНЬШЕ звёзд (0.78→0.92 — астрономические
 * сумерки, занавеси уже не читаются). На круге v76 непрерывно:
 * auroraKAt(1.00) = auroraKAt(0.00) = 0. Облака в game.ts
 * закрывают занавеси дополнительно (× (1 − 1.6·cloudK)). */
export function auroraKAt(p: number): number {
  const pc = Math.max(0, Math.min(1, p))
  if (pc <= 0.56) return 0
  if (pc <= 0.66) {
    const k = (pc - 0.56) / 0.10
    return k * k * (3 - 2 * k)
  }
  if (pc <= 0.78) return 1
  if (pc >= 0.92) return 0
  const k = (pc - 0.78) / 0.14
  return 1 - k * k * (3 - 2 * k)
}

/** v33: вечерняя ЛУНА — поднимается на ЗАПАДЕ (там же, где сел
 * солнце): передача света от солнца к луне идёт «на месте»,
 * без скачка направления через зенит. К полной ночи — 34° */
export function moonDirAt(p: number, out: THREE.Vector3): THREE.Vector3 {
  const azim = 3.70
  const elev = 0.14 + 0.46 * nightKAt(p)
  const ce = Math.cos(elev)
  // v54: Z-зеркало как у солнца (см. выше) — луна остаётся
  // в западной половине неба, лерп «солнце→луна» без скачка
  return out.set(Math.sin(azim) * ce, Math.sin(elev), -Math.cos(azim) * ce).normalize()
}

/** v33: зрение ботов в темноте — 1 днём → visionMul ночью */
export function nightVisionMul(nightK: number): number {
  const k = Math.max(0, Math.min(1, nightK))
  return 1 - (1 - NIGHT.visionMul) * k
}

/** v33: включённый фонарик ДЕМАСКИРУЕТ игрока (боты замечают
 * с ×flashDemask дистанции — только когда по-настоящему темно) */
export function flashVisMul(nightK: number, on: boolean): number {
  return on && nightK > NIGHT.flashOn ? NIGHT.flashDemask : 1
}

/** v35 «ИСКАТЕЛЬ»: фара-прожектор «БАРСА» демаскирует водителя
 * сильнее фонарика (×spotDemask) — дальний яркий конус с крыши
 * виден ботам даже сквозь сумрак; множитель посадки выключен */
export function spotVisMul(nightK: number, on: boolean): number {
  return on && nightK > NIGHT.flashOn ? NIGHT.spotDemask : 1
}

/** состояние дня на прогрессе p ∈ [0..1]. Без out — аллоцирует
 * (тестам); в кадровом цикле — передавать предвыделенный out
 * (нулевые аллокации, значения перезаписываются) */
export function dayStateAt(p: number, out?: DayState): DayState {
  const o = out ?? mkDayState()
  const pc = Math.max(0, Math.min(1, p))
  // сегмент палитры
  let i0 = 0
  for (let i = 0; i < DAY_KEYS.length - 1; i++) {
    if (pc >= DAY_KEYS[i].t && pc <= DAY_KEYS[i + 1].t) { i0 = i; break }
  }
  const k0 = DAY_KEYS[i0], k1 = DAY_KEYS[i0 + 1] ?? k0
  const kk = k1.t > k0.t ? (pc - k0.t) / (k1.t - k0.t) : 0

  const { elev, azim } = sunAngles(pc)
  const ce = Math.cos(elev)
  // v54 БАГФИКС «в полдень солнце стояло на СЕВЕРЕ»: фактический
  // север игры — −Z (компас: yaw=0 смотрит на (0,−1); миникарта:
  // +Z вниз), а формула считала север +Z — компасный пеленг солнца
  // был зеркален по N-S: рассвет 124° (ЮЮВ), кульминация 34° (ССВ,
  // тени падали на юг — в южном полушарии!), закат 319° (СЗ).
  // Зеркалим Z-компоненту (проверено расчётом пеленгов):
  // 56° (ВЮВ) → 146° (ЮЮВ) → 221° (ЮЗЮ) — полдень на ЮГЕ, как в
  // северном полушарии и как задумано в комментарии к sunAngles
  o.sunDir.set(Math.sin(azim) * ce, Math.sin(elev), -Math.cos(azim) * ce).normalize()
  o.sunElev = elev
  o.sunRawDir.copy(o.sunDir)   // v33: диск солнца — по «сырому» направлению
  // v33: ночь — главным источником света становится ЛУНА:
  // направление передаётся плавно (обе на западе — без скачка)
  o.nightK = nightKAt(pc)
  moonDirAt(pc, o.moonDir)
  if (o.nightK > 0) {
    const w = o.nightK * o.nightK * (3 - 2 * o.nightK)
    o.sunDir.lerp(o.moonDir, w).normalize()
  }

  lerpHex(k0.top, k1.top, kk, o.top)
  lerpHex(k0.bot, k1.bot, kk, o.bot)
  lerpHex(k0.sun, k1.sun, kk, o.sun)
  lerpHex(k0.ambSky, k1.ambSky, kk, o.ambSky)
  lerpHex(k0.ambGround, k1.ambGround, kk, o.ambGround)
  lerpHex(k0.disc, k1.disc, kk, o.disc)
  lerpHex(k0.waterTint, k1.waterTint, kk, o.waterTint)
  o.sunI = k0.sunI + (k1.sunI - k0.sunI) * kk
  o.ambI = k0.ambI + (k1.ambI - k0.ambI) * kk
  return o
}
