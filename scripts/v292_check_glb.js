#!/usr/bin/env node
// v292: проверка GLB после чистки .bin — каждый GLB должен быть
// самодостаточен (буферы встроены), внешних .bin-ссылок быть не должно
const fs = require('fs')
const path = require('path')

const dirs = ['public/models/vehicles', 'public/models/props', 'public/models/nature', 'public/models/buildings', 'public/models/items', 'public/models/weapons']
let broken = 0, checked = 0
for (const d of dirs) {
  if (!fs.existsSync(d)) continue
  for (const f of fs.readdirSync(d)) {
    if (!f.endsWith('.glb')) continue
    const buf = fs.readFileSync(path.join(d, f))
    if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') continue
    checked++
    const jsonLen = buf.readUInt32LE(12)
    const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen))
    const external = (json.buffers || []).some(b => b.uri && b.uri.endsWith('.bin'))
    if (external) { console.log('ВНИМАНИЕ, внешний .bin:', f); broken++ }
  }
}
console.log('проверено GLB:', checked, '| с внешним .bin:', broken)
process.exit(broken ? 1 : 0)
