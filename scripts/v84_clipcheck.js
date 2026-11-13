// v84_clipcheck.js — анализ свежескачанных клипов Mixamo:
// направление корня (X/Z), высота бёдер (прыжок?), длительность,
// набор костей (конвенция mixamorig)
const fs = require('fs')
const path = '/home/z/my-project/public/models/anims/'
const THREE = require('/home/z/my-project/node_modules/three')
// FBXLoader требует DOM-полифилл в Node — как в юнит-тестах проекта
global.self = global
global.document = {
  createElementNS: () => ({ style: {}, getContext: () => ({ fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }), canvas: { width: 8, height: 8 } }) }),
  createElement: () => ({ style: {}, getContext: () => null }),
}
global.window = global
global.navigator = { userAgent: 'node' }
const { FBXLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/FBXLoader.js')

const FILES = ['Rifle_Walk', 'Rifle_Run', 'v84_Rifle_Jump', 'v84_Rifle_Jump_In_Place',
  'v84_Rifle_Side_Step', 'v84_Rifle_Side_Step_2', 'v84_Backwards_Rifle_Walk', 'v84_Backwards_Rifle_Run',
  'Rifle_Aiming_Idle']

for (const nm of FILES) {
  try {
    const buf = fs.readFileSync(path + nm + '.fbx')
    const loader = new FBXLoader()
    const obj = loader.parse(buf.buffer, '')
    const clip = obj.animations?.[0]
    if (!clip) { console.log(nm, ': НЕТ КЛИПА'); continue }
    const hips = clip.tracks.find(t => t.name.includes('Hips.position'))
    const n = hips ? hips.times.length : 0
    let dx = 0, dz = 0, yMin = 1e9, yMax = -1e9
    if (hips) {
      const v = hips.values
      dx = v[(n - 1) * 3] - v[0]
      dz = v[(n - 1) * 3 + 2] - v[2]
      for (let i = 0; i < n; i++) { yMin = Math.min(yMin, v[i * 3 + 1]); yMax = Math.max(yMax, v[i * 3 + 1]) }
    }
    // у всех треков имена mixamorig…?
    const bad = clip.tracks.filter(t => !t.name.startsWith('mixamorig')).length
    console.log(`${nm}: dur=${clip.duration.toFixed(2)}s tracks=${clip.tracks.length} hipsKeys=${n}`,
      `root: dx=${dx.toFixed(0)}см dz=${dz.toFixed(0)}см`,
      `Y: ${yMin.toFixed(0)}..${yMax.toFixed(0)}см (Δ${(yMax - yMin).toFixed(0)})`,
      bad ? `!! ${bad} НЕ-костных треков` : '')
  } catch (e) {
    console.log(nm, ': ОШИБКА', e.message)
  }
}
