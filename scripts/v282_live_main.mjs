// v282_live_main.mjs — ЖИВЫЕ FPS-киты (проверка v282):
// esbuild-бандл weapons3d.ts + fetch-шим с диска. Для каждого из
// 15 китов: живой кит? скин-меши? клипы? fire/reload матчится?
// руки автора в сцене?
const out = await (async () => {
globalThis.self = globalThis   // three нужен self в node
const { build } = await import('esbuild')
const { writeFileSync, readFileSync } = await import('node:fs')
// бандл: экспортируем нужные функции
const entry = '/home/z/my-project/scripts/v282_entry.ts'
writeFileSync(entry, `
import { loadRealGuns, hasLiveFpsKit, animGunActions, realGunIds } from '../src/lib/game/weapons3d'
import * as THREE from 'three'
globalThis.__T = THREE
globalThis.__api = { loadRealGuns, hasLiveFpsKit, animGunActions, realGunIds }
`)
await build({
  entryPoints: [entry],
  bundle: true, format: 'esm', platform: 'node', minify: false,
  outfile: '/home/z/my-project/scripts/_v282_bundle.mjs',
  logLevel: 'silent',
})
// three отдельно (в node_modules)
const THREE = await import('three')
globalThis.THREE = THREE
// fetch-шим: /models/ → public/
const rf = globalThis.fetch
globalThis.fetch = async (url) => {
  if (typeof url === 'string' && url.startsWith('/models/')) {
    const buf = readFileSync('/home/z/my-project/public' + url)
    return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }
  }
  return rf(url)
}
globalThis.window = globalThis
await import('/home/z/my-project/scripts/_v282_bundle.mjs')
const { loadRealGuns, hasLiveFpsKit, animGunActions } = (globalThis).__api
await loadRealGuns()
// список 15 китов
const KITS = ['akm','m416','m16a2','uzi','aug','awm','mk23','p92','s1897','g17','p250','colt','l1a1','scarh','romero','aks74','ak74m','saiga12','sv99','tt43','crossbow']
let live = 0, dead = 0
for (const id of KITS) {
  if (!hasLiveFpsKit(id)) { console.log(id.padEnd(7), '— ФОЛБЭК (запечённый)'); dead++; continue }
  const acts = animGunActions(id)
  console.log(id.padEnd(7), 'ЖИВОЙ | fire:', acts?.fire?.name?.slice(0,28) ?? '—', '| reload:', acts?.reload?.name?.slice(0,28) ?? '—')
  live++
}
console.log(`\nИТОГ: живых ${live}, фолбэк ${dead} из ${KITS.length}`)
return 0
})()
process.exit(out)
