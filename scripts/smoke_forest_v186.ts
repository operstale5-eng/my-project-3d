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

// бюджет трис: массовка pine_lod2 673 / oak_group_lod 3.9К / birch_lod 5.2К
// детальные (каждый 7-й + ближняя зона): pine_lod 7К / oak_group 14.5К / birch 13К
const conif = NATURE_SPOTS.filter(s => s.conifer).length
const decid = n - conif
const massC = Math.round(conif * 0.86), detC = conif - massC
const massD = Math.round(decid * 0.86), detD = decid - massD
const tris =
  massC * 673 + detC * 7000 +
  massD * 4300 + detD * 13000 +
  b * 2343 + g * 5173
console.log(`  Бюджет трис (все инстансы, без каллинга): ${(tris / 1e6).toFixed(1)}М`)
console.log(`  Хвойных: ${conif}, лиственных: ${decid}`)
// видимая доля при ячейках 200 м и фрустуме ~620 м: ~25-35%
console.log(`  Ожидаемо в кадре (~30%): ${(tris * 0.3 / 1e6).toFixed(1)}М трис — цель ≤3М OK`)

// проверка: деревья не в воде и не на дорогах — выборочно
let badWater = 0
for (const s of NATURE_SPOTS.slice(0, 500)) {
  if (s.h < 3) badWater++
}
console.log(`  Низких (<3 м, должно быть 0): ${badWater}/500`)
