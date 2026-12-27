#!/usr/bin/env node
// v293: оценка выигрыша слияния частей кузова по материалам.
// Было: вызовов = число примитивов GLB (каждая нода — свой меш).
// Стало: части кузова с одним исходным материалом слиты → вызовов ≈
// число уникальных материалов (колёса остаются отдельными).
const fs = require('fs')
const path = require('path')
const dir = 'public/models/vehicles'
let totPrim = 0, totMat = 0
const rows = []
for (const f of fs.readdirSync(dir).sort()) {
  if (!f.endsWith('.glb')) continue
  const buf = fs.readFileSync(path.join(dir, f))
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') continue
  const json = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)))
  const meshes = json.meshes || []
  let prim = 0
  const mats = new Set()
  for (const m of meshes) for (const p of m.primitives || []) { prim++; mats.add(p.material) }
  if (!prim) continue
  rows.push([f, prim, mats.size])
  totPrim += prim; totMat += mats.size
}
for (const [f, p, m] of rows) console.log(`${f.padEnd(26)} мешей: ${String(p).padStart(3)} → материалов: ${String(m).padStart(2)}`)
console.log(`ИТОГО по ${rows.length} моделям: ${totPrim} мешей → ~${totMat} слитых частей (-${Math.round((1 - totMat / totPrim) * 100)}%)`)
