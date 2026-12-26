// v288_semantic_dedup.mjs — семантическая дедупликация юзер-FBX против
// интегрированных клипов: сигнатура = длительность×1e3 + число треков +
// хэш (bone→кривая) квантованных кватернионов/позиций. Ловит повторный
// экспорт Mixamo (md5 разный — движение то же). Вывод: что РЕАЛЬНО новое.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const ROOT = '/home/z/my-project'

const ENTRY = `
;(globalThis as any).document = {
  createElementNS: (_n: string, t: string) => ({ tagName: t, style: {}, setAttribute(){}, appendChild(){}, addEventListener(){}, removeEventListener(){}, width:0, height:0, src:'' }),
  createElement: (t: string) => ({ tagName: t, style: {}, setAttribute(){}, appendChild(){}, addEventListener(){}, removeEventListener(){}, width:0, height:0, src:'' }),
}
;(globalThis as any).self = globalThis
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

function sig(path: string): string | null {
  try {
    const buf = readFileSync(path)
    const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '')
    if (!g.animations?.length) return null
    // самый большой клип (FBX часто несёт доп. мелкие)
    const clip = g.animations.reduce((b: any, c: any) => (c.tracks.length > b.tracks.length ? c : b), g.animations[0])
    const h = createHash('md5')
    h.update(clip.duration.toFixed(3))
    h.update('|' + clip.tracks.length)
    for (const t of clip.tracks as any[]) {
      // кость без суффикса .quaternion/.position
      const bone = t.name.replace(/:.*$/, '').replace(/\\.(quaternion|position)$/, '')
      h.update(bone + ':' + t.times.length + ':')
      // квантованные значения: 1e-3 — отсекает шум переэкспорта
      const v = t.values
      const step = Math.max(1, Math.floor(v.length / 64)) * 4 - (Math.floor(v.length / 64) * 4) % 4 || 4
      for (let i = 0; i < v.length; i += step) h.update((Math.round(v[i] * 1e3) | 0) + ',')
    }
    return h.digest('hex').slice(0, 16)
  } catch (e) { return 'ERR ' + String(e).slice(0, 40) }
}

// интегрированные клипы (что уже в игре)
const integrated = new Map<string, string>()
const dirs = ['${ROOT}/public/models/anims', '${ROOT}/public/models/anims/prp']
for (const d of dirs) {
  for (const f of readdirSync(d)) {
    if (!f.endsWith('.fbx')) continue
    const s = sig(d + '/' + f)
    if (s) integrated.set(s, f)
  }
}
console.log('интегрировано клипов:', integrated.size)

// кандидаты юзера
const cands: [string, string][] = []
for (const f of readdirSync('${ROOT}/upload')) if (f.endsWith('.fbx')) cands.push(['отд', f, '${ROOT}/upload/' + f] as any)
for (const d of ['/tmp/v288up/prp', '/tmp/v288up/bsp']) {
  try {
    for (const f of readdirSync(d)) if (f.endsWith('.fbx')) cands.push([d.includes('/prp') ? 'prp' : 'bsp', f, d + '/' + f] as any)
  } catch {}
}
let dups = 0, news: string[] = []
for (const [tag, name, path] of cands as any[]) {
  const s = sig(path)
  if (!s) { console.log('[ОШИБКА]', name); continue }
  if (integrated.has(s)) { dups++; console.log('ДУБЛЬ  [' + tag + '] ' + name + ' = ' + integrated.get(s)) }
  else { news.push('НОВОЕ  [' + tag + '] ' + name + ' (' + s + ')') }
}
console.log('---')
for (const n of news) console.log(n)
console.log('ИТОГ: дубликатов ' + dups + ', новых ' + news.length)
`
const tmp = mkdtempSync(join(tmpdir(), 'v288dd-'))
writeFileSync(join(tmp, 'e.ts'), ENTRY)
await build({ entryPoints: [join(tmp, 'e.ts')], bundle: true, format: 'esm', platform: 'node', target: 'es2022', outfile: join(tmp, 'b.mjs'), logLevel: 'error', alias: { three: ROOT + '/node_modules/three' } })
const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'b.mjs')], { stdio: 'inherit', cwd: ROOT, timeout: 300000 })
process.exit(res.status ?? 1)
