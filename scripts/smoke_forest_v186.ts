// v186 smoke-тест: сколько точек леса/травы/кустов даёт buildWorld
// (headless: заглушки document/canvas — buildWorld рисует текстуры
// в canvas, но геометрию и ТОЧКИ РАССАДКИ считает без них)
// Заглушка ДО импорта world.ts (side-effect модуль)
const stubCanvas = () => {
  const ctx2d = {
    fillRect: () => { }, fillStyle: '', strokeStyle: '', lineWidth: 1,
    beginPath: () => { }, moveTo: () => { }, lineTo: () => { }, stroke: () => { },
    fill: () => { }, arc: () => { }, ellipse: () => { }, closePath: () => { },
    fillText: () => { }, strokeText: () => { }, font: '', textAlign: '', textBaseline: '',
    measureText: () => ({ width: 10 }), drawImage: () => { },
    createLinearGradient: () => ({ addColorStop: () => { } }),
    createRadialGradient: () => ({ addColorStop: () => { } }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: () => { }, save: () => { }, restore: () => { },
    translate: () => { }, rotate: () => { }, scale: () => { },
    quadraticCurveTo: () => { }, bezierCurveTo: () => { }, rect: () => { },
    clip: () => { }, setTransform: () => { }, clearRect: () => { },
    strokeRect: () => { }, fillRect: () => { },
    setLineDash: () => { }, createPattern: () => ({}),
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    lineCap: '', lineJoin: '', miterLimit: 1,
    globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true,
  }
  return {
    width: 64, height: 64, style: {},
    getContext: () => ctx2d,
    addEventListener: () => { }, removeEventListener: () => { },
  } as unknown as HTMLCanvasElement
}
;(globalThis as Record<string, unknown>).document = {
  createElement: (tag: string) => {
    if (tag === 'canvas') return stubCanvas()
    return { style: {}, appendChild: () => { } }
  },
  createElementNS: (_ns: string, tag: string) => stubCanvas(),
  body: { appendChild: () => { }, style: {} },
  head: { appendChild: () => { } },
  addEventListener: () => { },
  documentElement: { style: { setProperty: () => { } } },
}
import { NATURE_SPOTS, BUSH_SPOTS, GRASS_SPOTS, buildWorld } from '../src/lib/game/world'
import * as THREE from 'three'
const q = (process.argv[2] ?? 'ultra') as 'low' | 'high' | 'ultra'
const scene = new THREE.Scene()
try {
  buildWorld(scene, q)
} catch (e) {
  console.warn('buildWorld упал (без DOM может не хватать canvas):', (e as Error).message)
}

const n = NATURE_SPOTS.length, b = BUSH_SPOTS.length, g = GRASS_SPOTS.length
console.log(`\n[v186 smoke] quality=${q}`)
console.log(`  NATURE_SPOTS: ${n} деревьев (${(n / 256).toFixed(0)}/га, карта 256 га)`)
console.log(`  BUSH_SPOTS:   ${b} кустов`)
console.log(`  GRASS_SPOTS:  ${g} пучков травы`)

// бюджет трис v188: массовка pine_lod2 673 / oak_group_lod2 1.3К /
// birch_lod2 1.6К; детальные (350 м от спавна, каждый 2-й):
// pine_lod 7К / oak_group_lod 3.9К / birch_scan_lod 5.2К
const conif = NATURE_SPOTS.filter(s => s.conifer).length
const decid = n - conif
const massC = Math.round(conif * 0.97), detC = conif - massC
const massD = Math.round(decid * 0.97), detD = decid - massD
const tris =
  massC * 673 + detC * 7000 +
  massD * 1450 + detD * 4500 +
  b * 2343 + g * 775
console.log(`  Бюджет трис (все инстансы, без каллинга): ${(tris / 1e6).toFixed(1)}М`)
console.log(`  Хвойных: ${conif}, лиственных: ${decid}`)
// ячеистая видимость (v188): деревья ≤700 м ≈ π·700²/1600² = 60%;
// трава/кусты ≤170 м ≈ π·170²/(200²·64 ячеек)… проще: трава видна
// в круге 170 м → π·170²/81м² ≈ 1120 пучков из g
const visTrees = tris * 0.6 - (b * 2343 + g * 775) * 0.4
const visGrass = Math.min(g, Math.round(Math.PI * 170 * 170 / 81)) * 775
const visBush = Math.min(b, Math.round(Math.PI * 170 * 170 / 400)) * 2343
console.log(`  Ожидаемо в кадре: деревья ~${(visTrees / 1e6).toFixed(1)}М + трава ~${(visGrass / 1e6).toFixed(2)}М + кусты ~${(visBush / 1e6).toFixed(2)}М трис`)

// проверка: деревья не в воде и не на дорогах — выборочно
let badWater = 0
for (const s of NATURE_SPOTS.slice(0, 500)) {
  if (s.h < 3) badWater++
}
console.log(`  Низких (<3 м, должно быть 0): ${badWater}/500`)
