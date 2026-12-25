// v286_inventory.mjs — инвентаризация НОВОЙ партии анимаций (upload/):
// 10 одиночных FBX + Pistol_Handgun Locomotion Pack.zip (22 файла).
// Для каждого файла:
//   • риг-чек против Swat.fbx (кости mixamorig, % совпадения);
//   • стеки анимаций (в паках Mixamo бывает пустой «Take 001»);
//   • длительность/треки/габарит Hips;
//   • дедуп: md5 и «контентный отпечаток» (имена треков+длительность)
//     против ВСЕХ клипов public/models/anims/ — файл может называться
//     иначе, но быть тем же движением.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync, mkdirSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const ROOT = '/home/z/my-project'
const ANIMS = ROOT + '/public/models/anims'
const UP = ROOT + '/upload'

// --- 1. распакованные новые файлы ---
const NEW_FILES = [
  // одиночные FBX юзера (новая партия, сообщение «вверху файлы с анимацией»)
  'Jumping.fbx',
  'Roll Left (1).fbx',
  'Run And Throw Grenade.fbx',
  'Prone Backwards Start.fbx',
  'Prone To Crouch Transition.fbx',
  'Pistol Stand To Kneel.fbx',
  'Prone Right Turn.fbx',
  'Crawl Forward.fbx',
  'Roll Left.fbx',
  // пак пистолета (распакован в /tmp/hgp/pistol_pack)
  // — добавим программно ниже
]
const PACK_DIR = '/tmp/hgp/pistol_pack'
let packFiles = []
try {
  packFiles = readdirSync(PACK_DIR).filter(f => f.toLowerCase().endsWith('.fbx')).map(f => PACK_DIR + '/' + f)
} catch (e) { console.log('пак не распакован: ' + e.message) }

// --- entry TS ---
const ENTRY = `
;(globalThis as any).document = (globalThis as any).document ?? {
  createElementNS: (_ns: string, name: string) => ({
    tagName: name, style: {}, setAttribute() {}, appendChild() {},
    addEventListener() {}, removeEventListener() {}, width: 0, height: 0, src: '',
  }),
}
;(globalThis as any).self = (globalThis as any).self ?? globalThis
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

const ANIMS = ${JSON.stringify(ANIMS)}

function parseFbxBuf(buf: Buffer): THREE.Group {
  const loader = new FBXLoader()
  return loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
}
function clipBones(clip: THREE.AnimationClip): Set<string> {
  const s = new Set<string>()
  for (const t of clip.tracks) {
    if (!t.name.startsWith('mixamorig')) continue
    const nm = t.name.replace(/:/g, '')
    s.add(nm.slice(0, nm.lastIndexOf('.')))
  }
  return s
}
// контентный отпечаток: имена треков + длительность + ХЕШ ЗНАЧЕНИЙ
// ключей (квантованные до 4 знаков — ловит настоящие дубли даже
// после переименования файла; имена треков у mixamo одинаковые
// у ВСЕХ клипов, поэтому значения обязательны)
function fingerprint(clip: THREE.AnimationClip): string {
  const h = createHash('md5')
  h.update(clip.tracks.map(t => t.name.replace(/:/g, '')).sort().join('|'))
  h.update('@' + clip.duration.toFixed(2))
  for (const t of clip.tracks) {
    const v = t.values as unknown as number[]
    // каждый 4-й ключ, квантование 1e-4 — устойчиво к бинарному шуму
    for (let i = 0; i < v.length; i += 12) h.update(Math.round(v[i] * 1e4) + ',')
  }
  return h.digest('hex').slice(0, 12)
}
function bestClip(g: THREE.Group): THREE.AnimationClip {
  return g.animations.reduce((b, c) => (c.tracks.length > b.tracks.length ? c : b), g.animations[0])
}

// эталон рига
const swat = parseFbxBuf(readFileSync(ANIMS + '/../Swat.fbx'))
const swatBones = new Set<string>()
swat.traverse(o => { if ((o as THREE.Bone).isBone) swatBones.add(o.name.replace(/:/g, '')) })

// существующие клипы: md5-файла + отпечаток контента
const existing = new Map<string, string>()   // fp -> имя файла в игре
const walk = (dir: string) => {
  for (const f of readdirSync(dir, { withFileTypes: true } as any)) {
    const p = dir + '/' + f.name
    if (f.isDirectory()) walk(p)
    else if (f.name.toLowerCase().endsWith('.fbx')) {
      try {
        const g = parseFbxBuf(readFileSync(p))
        if (g.animations?.length) existing.set(fingerprint(bestClip(g)), f)
      } catch { /* битый — пропускаем */ }
    }
  }
}
walk(ANIMS)
console.log('существующих отпечатков: ' + existing.size)

const results: any[] = []
for (const abs of ${JSON.stringify([])} ) {}
const FILES_ABS: [string, string][] = ${JSON.stringify(
  NEW_FILES.map(f => [UP + '/' + f, f]).concat(packFiles.map(f => ['PACK:' + f, f.split('/').pop()]))
)}
for (const [abs, label] of FILES_ABS) {
  const path = abs.startsWith('PACK:') ? abs.slice(5) : abs
  try {
    const buf = readFileSync(path)
    const md5 = createHash('md5').update(buf).digest('hex').slice(0, 10)
    const g = parseFbxBuf(buf)
    if (!g.animations?.length) { results.push({ label, md5, error: 'НЕТ АНИМАЦИЙ' }); continue }
    const stacks = g.animations.map(c => ({ n: c.name, t: c.tracks.length, d: +c.duration.toFixed(2) }))
    const clip = bestClip(g)
    const bones = clipBones(clip)
    let inter = 0
    for (const b of bones) if (swatBones.has(b)) inter++
    const pct = bones.size ? Math.round(100 * inter / bones.size) : 0
    // hips-габарит
    let hb: any = null
    for (const tr of clip.tracks) {
      if (tr.name.replace(/:/g, '') === 'mixamorigHips.position') {
        const t = tr as THREE.VectorKeyframeTrack, v = t.values as any, n = t.times.length
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9
        for (let i = 0; i < n; i++) {
          const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2]
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
        }
        hb = { dx: +((maxX - minX) / 100).toFixed(2), dy: +((maxY - minY) / 100).toFixed(2), dz: +((maxZ - minZ) / 100).toFixed(2) }
        break
      }
    }
    const fp = fingerprint(clip)
    const dup = existing.get(fp) ?? results.find(r => r.fp === fp && !r.error)?.label ?? null
    results.push({
      label, md5, stacks: stacks.length, best: clip.name, tracks: clip.tracks.length,
      dur: +clip.duration.toFixed(2), bones: bones.size, rig: pct,
      hips: hb, fp, dup,
    })
  } catch (e) { results.push({ label, error: String(e) }) }
}
console.log(JSON.stringify(results, null, 1))
writeFileSync(${JSON.stringify(ROOT + '/scripts/.build/v286_inventory.json')}, JSON.stringify(results, null, 2))
`

const tmp = mkdtempSync(join(tmpdir(), 'v286-'))
writeFileSync(join(tmp, 'entry.ts'), ENTRY)
await build({
  entryPoints: [join(tmp, 'entry.ts')],
  bundle: true, format: 'esm', platform: 'node', target: 'es2022',
  outfile: join(tmp, 'bundle.mjs'), logLevel: 'error',
  alias: { three: ROOT + '/node_modules/three' },
})
mkdirSync(ROOT + '/scripts/.build', { recursive: true })
const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'bundle.mjs')], { stdio: 'inherit', cwd: ROOT })
process.exit(res.status ?? 0)
