// v284: калибровка кластерной рассадки травы — статистика по
// GRASS_SPOTS (высоты, вода, города) из игрового world.ts.
// Заглушки ДО импорта world.ts (side-effect модуль) — как в
// scripts/smoke_forest_v186.ts.
const stubCanvas = () => {
  const ctx2d = {
    fillRect: () => { }, fillStyle: '', strokeStyle: '', lineWidth: 1,
    beginPath: () => { }, moveTo: () => { }, lineTo: () => { }, stroke: () => { },
    fill: () => { }, arc: () => { }, ellipse: () => { }, closePath: () => { },
    fillText: () => { }, strokeText: () => { }, font: '', textAlign: '', textBaseline: '',
    measureText: () => ({ width: 10 }), drawImage: () => { },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop: () => { } }),
    createRadialGradient: () => ({ addColorStop: () => { } }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: () => { }, save: () => { }, restore: () => { },
    translate: () => { }, rotate: () => { }, scale: () => { },
    quadraticCurveTo: () => { }, bezierCurveTo: () => { }, rect: () => { },
    clip: () => { }, clearRect: () => { }, strokeRect: () => { },
    setLineDash: () => { }, createPattern: () => ({}),
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    lineCap: '', lineJoin: '', miterLimit: 1,
    globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: true,
  }
  return {
    width: 64, height: 64, style: {},
    getContext: () => ctx2d,
    addEventListener: () => { }, removeEventListener: () => { },
  }
}
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : { style: {}, appendChild: () => { } }),
  createElementNS: (_ns, tag) => stubCanvas(),
  body: { appendChild: () => { }, style: {} },
  head: { appendChild: () => { } },
  addEventListener: () => { },
  documentElement: { style: { setProperty: () => { } } },
}
globalThis.window = { addEventListener: () => { }, devicePixelRatio: 1 }

const { buildWorld, GRASS_SPOTS, isWater } = await import('/home/z/my-project/src/lib/game/world.ts')
const THREE = await import('three')
const scene = new THREE.Scene()
buildWorld(scene, 'ultra')
const mh = (x, z) => {
  const y = scene.userData.meshHeight ? scene.userData.meshHeight(x, z) : NaN
  return y
}
// meshHeight на WorldData; вытащим через второй вызов? buildWorld вернул данные:
// (в smoke-тесте: buildWorld(scene,q) возвращает wd с meshHeight)

console.log('GRASS_SPOTS:', GRASS_SPOTS.length)

// воспроизводим НОВУЮ логику game.ts (v284) 1-в-1 на реальных точках:
// - одиночный пучок на каждой точке (grass_lod / grass_dry 50/50 на y>14)
// - кластер: lush (y 2.5..20) && rand() < (y>14 ? 0.15 : 0.35)
//   → 6-14 пучков в радиусе 2.5-5 м (sqrt-равномерно по кругу)
// - фильтры: isFinite(meshY), isWater, towns(+12)
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const wd = buildWorld(new THREE.Scene(), 'ultra')  // wd.towns, wd.meshHeight
const meshY = wd.meshHeight
const rand = mulberry32(1234)
let total = 0, singles = 0, clusters = 0, dryClusters = 0, filtered = 0, clusterBlades = 0
for (const sp of GRASS_SPOTS) {
  const y = meshY(sp.x, sp.z)
  if (!isFinite(y)) { filtered++; continue }
  if (isWater(sp.x, sp.z)) { filtered++; continue }
  let inTown = false
  for (const t of wd.towns) {
    if (Math.hypot(sp.x - t.x, sp.z - t.z) < t.radius + 12) { inTown = true; break }
  }
  if (inTown) { filtered++; continue }
  // одиночный пучок (считаем успешным — прототип упакован)
  singles++; total++
  const lush = y >= 2.5 && y <= 20
  const dry = y > 14
  const pCluster = dry ? 0.15 : (lush ? 0.35 : 0)
  if (lush && rand() < pCluster) {
    clusters++
    if (dry) dryClusters++
    const n = 6 + Math.floor(rand() * 9) // 6-14
    const cr = 2.5 + rand() * 2.5
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2
      const rr = Math.sqrt(rand()) * cr
      const gx = sp.x + Math.cos(a) * rr, gz = sp.z + Math.sin(a) * rr
      const gy = meshY(gx, gz)
      if (!isFinite(gy)) continue
      if (isWater(gx, gz)) continue
      clusterBlades++; total++
    }
  }
}
console.log('--- v284 логика game.ts (1-в-1) ---')
console.log('точек GRASS_SPOTS:', GRASS_SPOTS.length, '| отфильтровано (высота/вода/город):', filtered)
console.log('одиночных пучков:', singles, '| кластеров:', clusters, '(сухих:', dryClusters + ')')
console.log('пучков в кластерах:', clusterBlades)
console.log('ИТОГО инстансов v284:', total, '| v283 было ~', GRASS_SPOTS.length, '| лимит 26000:', total <= 26000 ? 'OK' : 'ПРЕВЫШЕН', '| 2x v283:', total <= GRASS_SPOTS.length * 2 ? 'OK' : 'ПРЕВЫШЕН')
