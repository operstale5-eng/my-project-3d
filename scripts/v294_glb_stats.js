// v294_glb_stats.js — треугольники и число мешей в каждой GLB-модели игры
// (без браузера: читается JSON-часть файла). Запуск: node scripts/v294_glb_stats.js
const fs = require('fs')
const path = require('path')
const ROOT = '/home/z/my-project/public/models'
const rows = []
const names = {}
function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f)
    const st = fs.statSync(p)
    if (st.isDirectory()) { if (f !== 'draco_backup_v189') walk(p); continue }
    if (!f.endsWith('.glb')) continue
    const buf = fs.readFileSync(p)
    if (buf.readUInt32LE(0) !== 0x46546c67) continue
    const jsonLen = buf.readUInt32LE(12)
    let j
    try { j = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) } catch (e) { rows.push({ f: p.slice(ROOT.length + 1), err: String(e).slice(0, 60) }); continue }
    const acc = j.accessors || []
    let tris = 0, prims = 0, meshes = 0, maxOne = 0
    for (const m of j.meshes || []) {
      meshes++
      let mt = 0
      for (const pr of m.primitives || []) {
        prims++
        const a = acc[pr.indices ?? pr.attributes?.POSITION]
        const n = a?.count ?? 0
        const t = Math.round(n / 3 * (pr.mode === 4 || pr.mode === 5 || pr.mode === 6 ? 0.5 : 1))
        tris += t; mt += t
      }
      maxOne = Math.max(maxOne, mt)
    }
    // сколько раз меши повторяются в узлах сцены (инстансы внутри файла)
    let nodeMult = 1
    try {
      const cnt = {}
      for (const n of j.nodes || []) if (n.mesh !== undefined) cnt[n.mesh] = (cnt[n.mesh] || 0) + 1
      let sum = 0
      for (const k in cnt) sum += cnt[k]
      nodeMult = meshes ? sum / meshes : 1
    } catch { /* noop */ }
    const rel = p.slice(ROOT.length + 1)
    const nodeNames = (j.nodes || []).map(n => n.name || '').filter(Boolean)
    for (const nm of nodeNames) if (/^(Object_\d+|bodyTex|carousel)/.test(nm)) names[nm] = (names[nm] || new Set()), names[nm].add(rel)
    rows.push({ f: rel, mb: +(buf.length / 1048576).toFixed(1), meshes, prims, tris: Math.round(tris * nodeMult), maxOne: Math.round(maxOne), imgs: (j.images || []).length, nodes: (j.nodes || []).length, trisPerMb: buf.length ? Math.round(tris / (buf.length / 1048576)) : 0 })
  }
}
walk(ROOT)
rows.sort((a, b) => (b.tris || 0) - (a.tris || 0))
const fmt = n => n.toLocaleString('ru')
console.log('ФАЙЛ'.padEnd(52), 'МБ', 'мешей', 'треугольников', 'макс.меш', 'картинок')
for (const r of rows.slice(0, 60)) console.log(String(r.f).slice(0, 52).padEnd(52), String(r.mb).padStart(4), String(r.meshes).padStart(5), fmt(r.tris).padStart(13), fmt(r.maxOne).padStart(9), String(r.imgs).padStart(5))
console.log('\nИТОГО по всем GLB:', rows.length, 'файлов,', fmt(rows.reduce((s, r) => s + (r.tris || 0), 0)), 'треугольников,', rows.reduce((s, r) => s + (r.meshes || 0), 0), 'мешей')
const dirs = {}
for (const r of rows) { const d = r.f.split('/')[0]; dirs[d] = dirs[d] || { n: 0, tris: 0, meshes: 0, mb: 0 }; dirs[d].n++; dirs[d].tris += r.tris || 0; dirs[d].meshes += r.meshes || 0; dirs[d].mb += r.mb }
console.log('\nПО КАТАЛОГАМ:')
for (const d in dirs) console.log('  ' + d.padEnd(16), String(dirs[d].n).padStart(4), 'файлов', fmt(dirs[d].tris).padStart(13), 'трис', String(dirs[d].meshes).padStart(6), 'мешей', dirs[d].mb.toFixed(0).padStart(5), 'МБ')
console.log('\nИМЕНА УЗЛОВ (из панели «Кто рисует»):')
for (const nm of Object.keys(names).sort()) console.log('  ' + nm.padEnd(12), [...names[nm]].slice(0, 6).join(', '))
fs.writeFileSync('/home/z/my-project/scripts/_v294_glb_stats.json', JSON.stringify(rows, null, 1))
