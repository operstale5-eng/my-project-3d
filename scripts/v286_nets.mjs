// v286_nets.mjs — ЧИСТОЕ смещение корня (end−start) для новых клипов:
// направление дуг/стрейфов (mixamo: персонаж смотрит +Z, ПРАВО = −X)
// + сравнение с существующими (семантические дубли?)
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = '/home/z/my-project'
const ANIMS = ROOT + '/public/models/anims'
const UP = ROOT + '/upload'
const PACK = '/tmp/hgp/pistol_pack'

const FILES = [
  // новые кандидаты
  [UP + '/Jumping.fbx', 'NEW Jumping'],
  [UP + '/Roll Left.fbx', 'NEW Roll Left'],
  [UP + '/Run And Throw Grenade.fbx', 'NEW RunGrenade'],
  [UP + '/Prone Backwards Start.fbx', 'NEW ProneBackStart'],
  [UP + '/Prone To Crouch Transition.fbx', 'NEW ProneToCrouch'],
  [UP + '/Pistol Stand To Kneel.fbx', 'NEW PistolKneelIn'],
  [UP + '/Prone Right Turn.fbx', 'NEW ProneTurnR'],
  [UP + '/Crawl Forward.fbx', 'NEW CrawlFwd'],
  [PACK + '/pistol jump.fbx', 'NEW pistolJump'],
  [PACK + '/pistol jump (2).fbx', 'NEW pistolJump2'],
  [PACK + '/pistol strafe.fbx', 'NEW pistolStrafe'],
  [PACK + '/pistol strafe (2).fbx', 'NEW pistolStrafe2'],
  [PACK + '/pistol run arc.fbx', 'NEW pistolRunArc'],
  [PACK + '/pistol run arc (2).fbx', 'NEW pistolRunArc2'],
  [PACK + '/pistol run backward arc.fbx', 'NEW pistolRunBackArc'],
  [PACK + '/pistol run backward arc (2).fbx', 'NEW pistolRunBackArc2'],
  [PACK + '/pistol run backward.fbx', 'NEW pistolRunBack'],
  [PACK + '/pistol walk arc.fbx', 'NEW pistolWalkArc'],
  [PACK + '/pistol walk arc (2).fbx', 'NEW pistolWalkArc2'],
  [PACK + '/pistol walk backward arc.fbx', 'NEW pistolWalkBackArc'],
  [PACK + '/pistol walk backward arc (2).fbx', 'NEW pistolWalkBackArc2'],
  [PACK + '/pistol walk.fbx', 'NEW pistolWalk'],
  [PACK + '/pistol kneeling idle.fbx', 'NEW pistolKneelIdle'],
  [PACK + '/pistol kneel to stand.fbx', 'NEW pistolKneelOut'],
  // существующие — для сравнения семантики
  [ANIMS + '/Rifle_Jump.fbx', 'OLD Rifle_Jump'],
  [ANIMS + '/Rifle_Prone_Forward.fbx', 'OLD ProneForward'],
  [ANIMS + '/Rifle_Prone_Roll.fbx', 'OLD ProneRoll'],
  [ANIMS + '/Pistol_Run.fbx', 'OLD Pistol_Run'],
  [ANIMS + '/Pistol_Back_Walk.fbx', 'OLD Pistol_Back_Walk'],
  [ANIMS + '/Rifle_Prone_Turn.fbx', 'OLD ProneTurn'],
]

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
import { readFileSync } from 'node:fs'

const FILES: [string, string][] = ${JSON.stringify(FILES)}
for (const [path, label] of FILES) {
  try {
    const buf = readFileSync(path)
    const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
    const clip = g.animations.reduce((b: any, c: any) => (c.tracks.length > b.tracks.length ? c : b), g.animations[0])
    let tr: any = null
    for (const t of clip.tracks) if (t.name.replace(/:/g, '') === 'mixamorigHips.position') { tr = t; break }
    if (!tr) { console.log(label + ': нет Hips.position'); continue }
    const v = tr.values as any, n = tr.times.length
    const net = (i: number) => +(v[(n - 1) * 3 + i] - v[i]).toFixed(1)  // см: end−start
    // поворот корня за клип (yaw, градусы)
    let q: any = null
    for (const t of clip.tracks) if (t.name.replace(/:/g, '') === 'mixamorigHips.quaternion') { q = t; break }
    let yaw = ''
    if (q) {
      const a = new THREE.Quaternion(q.values[0], q.values[1], q.values[2], q.values[3])
      const b = new THREE.Quaternion(q.values[(n-1)*4], q.values[(n-1)*4+1], q.values[(n-1)*4+2], q.values[(n-1)*4+3])
      const e1 = new THREE.Euler().setFromQuaternion(a, 'YXZ')
      const e2 = new THREE.Euler().setFromQuaternion(b, 'YXZ')
      yaw = (+THREE.MathUtils.radToDeg(e2.y - e1.y).toFixed(0)) + '°'
    }
    console.log(label.padEnd(24) + ' netX=' + (net(0)/100).toFixed(2) + 'м netY=' + (net(1)/100).toFixed(2) + 'м netZ=' + (net(2)/100).toFixed(2) + 'м yaw=' + yaw + ' dur=' + clip.duration.toFixed(2) + 'с')
  } catch (e) { console.log(label + ': ERROR ' + e) }
}
`
const tmp = mkdtempSync(join(tmpdir(), 'v286n-'))
writeFileSync(join(tmp, 'entry.ts'), ENTRY)
await build({
  entryPoints: [join(tmp, 'entry.ts')],
  bundle: true, format: 'esm', platform: 'node', target: 'es2022',
  outfile: join(tmp, 'b.mjs'), logLevel: 'error',
  alias: { three: ROOT + '/node_modules/three' },
})
const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'b.mjs')], { stdio: 'inherit', cwd: ROOT })
process.exit(res.status ?? 0)
