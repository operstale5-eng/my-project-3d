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
  { t: 0.62, top: 0x0a1226, bot: 0x101828, sun: 0x9fb4d8, sunI: 0.20, ambSky: 0x6a7a9a, ambGround: 0x2e3230, ambI: 0.44, disc: 0xdfeefc, waterTint: 0x18243a },
  { t: 1.00, top: 0x081022, bot: 0x0d1524, sun: 0x9ab0d6, sunI: 0.18, ambSky: 0x647492, ambGround: 0x2c302e, ambI: 0.42, disc: 0xd8e8f8, waterTint: 0x141f33 },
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
 * после — солнце уходит ПОД горизонт (к p=1 → −17°) */
export function sunAngles(p: number): { elev: number; azim: number } {
  const pc = Math.max(0, Math.min(1, p))
  const elev = pc < 0.3
    ? 0.66 + (0.84 - 0.66) * (pc / 0.3)
    : pc <= 0.5
      ? 0.84 - (0.84 - 0.10) * ((pc - 0.3) / 0.2)
      : 0.10 - 0.40 * ((pc - 0.5) / 0.5)
  // азимут: утро ~56° (восток-юг) → закат ~221° (запад-юг);
  // после заката (диск скрыт) не крутим
  const azim = 0.98 + (3.85 - 0.98) * Math.min(1, pc / 0.55)
  return { elev, azim }
}

/** v33: 0 днём → 1 в полной ночи (smoothstep duskStart→full) */
export function nightKAt(p: number): number {
  const pc = Math.max(0, Math.min(1, p))
  if (pc <= NIGHT.duskStart) return 0
  if (pc >= NIGHT.full) return 1
  const k = (pc - NIGHT.duskStart) / (NIGHT.full - NIGHT.duskStart)
  return k * k * (3 - 2 * k)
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
