// ============================================================
// v29 «ЗАКАТ»: цикл дня. Солнце едет по небу за время матча
// (утро → день → золотой час → закат): направление света и
// теней, цвет/интенсивность солнца и ambient, палитра неба,
// тон солнечного диска, отражение неба в воде.
// Матч ≈ 10.5 мин → прогресс p = matchTime/630 (клампится).
// Модуль ЧИСТЫЙ (без DOM/сцены) — юнит-тестируется headless;
// game.ts применяет состояние к свету/небу каждый кадр.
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

// ключевые кадры: утро → полдень → золотой час → закат
// (цвета в srgb-хексах; THREE конвертирует в линейное — сравнивать
// «теплоту» надо по линейным значениям, R заката СТРОГО выше дня)
export const DAY_KEYS: DayKey[] = [
  { t: 0.00, top: 0x6aa0d4, bot: 0xe4ddd6, sun: 0xfff2dd, sunI: 1.00, ambSky: 0xdfeaf2, ambGround: 0x6b7a5a, ambI: 1.00, disc: 0xfff6dc, waterTint: 0x7b94b8 },
  { t: 0.50, top: 0x4f88c8, bot: 0xd6e2e6, sun: 0xffedc4, sunI: 1.05, ambSky: 0xdce8f0, ambGround: 0x6f7d5c, ambI: 1.00, disc: 0xfff2cc, waterTint: 0x6b8fb8 },
  { t: 0.78, top: 0x3f5e96, bot: 0xe8b57e, sun: 0xffc27a, sunI: 0.82, ambSky: 0xd8ccc4, ambGround: 0x6a6252, ambI: 0.90, disc: 0xffd9a0, waterTint: 0xc09878 },
  { t: 1.00, top: 0x27335c, bot: 0xf08a58, sun: 0xff8b48, sunI: 0.52, ambSky: 0xa9b0cc, ambGround: 0x55524a, ambI: 0.72, disc: 0xffb070, waterTint: 0xb87a5e },
]

export interface DayState {
  sunDir: THREE.Vector3   // направление НА солнце (нормирован)
  top: THREE.Color
  bot: THREE.Color
  sun: THREE.Color
  sunI: number
  ambSky: THREE.Color
  ambGround: THREE.Color
  ambI: number
  disc: THREE.Color
  waterTint: THREE.Color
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
  }
}

/** высота/азимут солнца на прогрессе p (север = +Z, восток = +X) */
export function sunAngles(p: number): { elev: number; azim: number } {
  // высота: 38° утром → 48° в полдень → 6° на закате
  const elev = p < 0.5
    ? 0.66 + (0.84 - 0.66) * (p * 2)
    : 0.84 - (0.84 - 0.10) * ((p - 0.5) * 2)
  // азимут: утро ~56° (восток-юг) → закат ~221° (запад-юг)
  const azim = 0.98 + (3.85 - 0.98) * p
  return { elev, azim }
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
  o.sunDir.set(Math.sin(azim) * ce, Math.sin(elev), Math.cos(azim) * ce).normalize()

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
