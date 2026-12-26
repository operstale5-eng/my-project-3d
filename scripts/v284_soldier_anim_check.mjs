// v284_soldier_anim_check.mjs — проверка НОВЫХ клипов игрока (FBX из upload/)
// перед интеграцией в soldier.ts. Запуск: node scripts/v284_soldier_anim_check.mjs
//
// Для каждого нового FBX (уже скопированного в public/models/anims/):
//   • парсим тем же пайплайном, что и рантайм (FBXLoader.parse из three);
//   • число треков, длительность клипа;
//   • наличие ключевых костей 'Hips'/'Spine'/'Head' в треках;
//   • совпадение имён костей со скелетом Swat.fbx (>= 90% — риг тот же);
//   • габарит движения корня (mixamorig:Hips, метры; FBX в сантиметрах);
//   • есть ли «хвост возврата в Т-позу» (последний ключ Hips.position.y
//     резко выше среднего — как у death-клипов Mixamo).
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = '/home/z/my-project'
const ANIMS = ROOT + '/public/models/anims'

// --- entry: TS-файл, который делает всю работу через three ---
const ENTRY = `
// Заглушки DOM для FBXLoader.parse в Node (текстуры не нужны —
// парсим только скелет/клипы; embedded-текстуры идут через
// TextureLoader → ImageLoader → document.createElementNS)
;(globalThis as any).document = (globalThis as any).document ?? {
  createElementNS: (_ns: string, name: string) => ({
    tagName: name, style: {}, setAttribute() {}, appendChild() {},
    addEventListener() {}, removeEventListener() {},
    width: 0, height: 0, src: '',
  }),
}
;(globalThis as any).self = (globalThis as any).self ?? globalThis

import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { readFileSync, writeFileSync } from 'node:fs'

const ANIMS = ${JSON.stringify(ANIMS)}
const FILES = ${JSON.stringify([
  // v285: третья партия + PRP (24 новых файла)
  'Rifle_Kneel_To_Prone.fbx',
  'Rifle_Prone_To_Kneel.fbx',
  'Rifle_Prone_Roll.fbx',
  'Swim_To_Edge.fbx',
  'Rifle_Throw_Grenade.fbx',
  'Pistol_Back_Walk.fbx',
  'Rifle_Idle.fbx',
  'Pistol_Idle_2.fbx',
  'Firing_Rifle_Alt.fbx',
  'prp/run_forward_left.fbx',
  'prp/run_forward_right.fbx',
  'prp/run_backward_left.fbx',
  'prp/run_backward_right.fbx',
  'prp/sprint_forward.fbx',
  'prp/sprint_forward_left.fbx',
  'prp/sprint_forward_right.fbx',
  'prp/death_from_the_front.fbx',
  'prp/death_from_the_back.fbx',
  'prp/death_from_right.fbx',
  'prp/jump_up.fbx',
  'prp/jump_loop.fbx',
  'prp/jump_down.fbx',
  'prp/idle_aiming.fbx',
  'prp/idle_crouching_aiming.fbx',
])}

function parseFbx(file: string): THREE.Group {
  const buf = readFileSync(ANIMS + '/' + file)
  const loader = new FBXLoader()
  // FBXLoader.parse(buffer, path) — тот же код, что и в рантайме
  return loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
}

// набор костей скелета из треков клипа (без namespace, как preprocessClip)
function clipBones(clip: THREE.AnimationClip): Set<string> {
  const s = new Set<string>()
  for (const t of clip.tracks) {
    if (!t.name.startsWith('mixamorig')) continue
    const nm = t.name.replace(/:/g, '')
    // '.position'/'.quaternion' отрезаем
    s.add(nm.slice(0, nm.lastIndexOf('.')))
  }
  return s
}

// набор костей СКЕЛЕТА модели (Bone-ноды)
function modelBones(root: THREE.Object3D): Set<string> {
  const s = new Set<string>()
  root.traverse(o => { if ((o as THREE.Bone).isBone) s.add(o.name.replace(/:/g, '')) })
  return s
}

// габарит движения корня: Hips.position по ключам, СМ → метры
function hipsBounds(clip: THREE.AnimationClip) {
  let t: THREE.VectorKeyframeTrack | null = null
  for (const tr of clip.tracks) {
    const nm = tr.name.replace(/:/g, '')
    if (nm === 'mixamorigHips.position') { t = tr as THREE.VectorKeyframeTrack; break }
  }
  if (!t) return null
  const v = t.values as unknown as number[]
  const n = t.times.length
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9
  let ySum = 0
  for (let i = 0; i < n; i++) {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
    ySum += y
  }
  const yMean = ySum / n
  const yLast = v[(n - 1) * 3 + 1]
  return {
    dx: (maxX - minX) / 100, dy: (maxY - minY) / 100, dz: (maxZ - minZ) / 100,
    // «встал в Т-позу в конце»: последний ключ ВЫШЕ среднего на >30 см
    tposeTail: yLast > yMean + 30,
    n,
  }
}

// ---- эталон: Swat.fbx (скелет) ----
const swat = parseFbx('Swat.fbx'.replace('.fbx', '.fbx')) // Swat лежит в /models/
`
// Swat.fbx лежит в /models/, не в /models/anims/ — поправим путь ниже.
// Проще: скопируем логику с явным путём.
const ENTRY_FINAL = ENTRY.replace(
  "const swat = parseFbx('Swat.fbx'.replace('.fbx', '.fbx')) // Swat лежит в /models/\n",
  '',
) + `
const swatBuf = readFileSync(${JSON.stringify(ROOT + '/public/models/Swat.fbx')})
const swat = new FBXLoader().parse(
  swatBuf.buffer.slice(swatBuf.byteOffset, swatBuf.byteOffset + swatBuf.byteLength), '')
const swatBones = modelBones(swat)
console.log('=== Скелет Swat.fbx: костей=' + swatBones.size)

const rows: any[] = []
for (const f of FILES) {
  try {
    const g = parseFbx(f)
    if (!g.animations?.length) { console.log(f + ': НЕТ АНИМАЦИЙ'); continue }
    // v284: в файле может быть НЕСКОЛЬКО стеков (пустой «Take 001» +
    // реальный «mixamo.com») — перечисляем все, берём лучший
    const all = g.animations.map((c) => ({ name: c.name, tracks: c.tracks.length, dur: +c.duration.toFixed(2) }))
    const clip = g.animations.reduce((b, c) => (c.tracks.length > b.tracks.length ? c : b), g.animations[0])
    console.log('  ' + f + ' stacks: ' + JSON.stringify(all) + ' -> лучший: ' + clip.name)
    const bones = clipBones(clip)
    let inter = 0
    for (const b of bones) if (swatBones.has(b)) inter++
    const pct = bones.size ? Math.round(100 * inter / bones.size) : 0
    const has = (nm: string) => bones.has('mixamorig' + nm) || [...bones].some(b => b.endsWith(nm))
    const hb = hipsBounds(clip)
    rows.push({
      file: f, tracks: clip.tracks.length, dur: +clip.duration.toFixed(2),
      bones: bones.size, match: pct,
      Hips: has('Hips'), Spine: has('Spine'), Head: has('Head'),
      hips: hb ? { dx: +hb.dx.toFixed(2), dy: +hb.dy.toFixed(2), dz: +hb.dz.toFixed(2), keys: hb.n, tposeTail: hb.tposeTail } : null,
    })
  } catch (e) {
    rows.push({ file: f, error: String(e) })
  }
}
console.table ? console.table(rows) : console.log(JSON.stringify(rows, null, 2))
writeFileSync(${JSON.stringify(ROOT + '/scripts/v284_check_result.json')}, JSON.stringify(rows, null, 2))
`

const tmp = mkdtempSync(join(tmpdir(), 'v284-'))
const entryPath = join(tmp, 'v284_entry.ts')
writeFileSync(entryPath, ENTRY_FINAL)

await build({
  entryPoints: [entryPath],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  outfile: join(tmp, 'v284_bundle.mjs'),
  logLevel: 'error',
  // three из node_modules проекта
  alias: { three: ROOT + '/node_modules/three' },
})

const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'v284_bundle.mjs')], { stdio: 'inherit', cwd: ROOT })
process.exit(res.status ?? 0)
