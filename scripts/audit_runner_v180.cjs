// v180 ФИНАЛЬНЫЙ АУДИТ: все GLB игры через настоящие загрузчики
// (headless chromium + DRACO/meshopt). Печатает таблицу и вердикт.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')

const nature = fs.readdirSync('/home/z/my-project/public/models/nature').filter(f => f.endsWith('.glb'))
const weapons = fs.readdirSync('/home/z/my-project/public/models/weapons').filter(f => f.endsWith('.glb'))
const anims = fs.readdirSync('/home/z/my-project/public/models/anims').filter(f => f.endsWith('.glb'))
const all = [
  ...nature.map(f => `nature/${f}`),
  ...weapons.map(f => `weapons/${f}`),
  ...anims.map(f => `anims/${f}`),
]
console.log(`прогон: ${all.length} GLB (nature ${nature.length} + weapons ${weapons.length} + anims ${anims.length})`)

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  p.on('pageerror', e => console.log('PAGE-ERR:', String(e).slice(0, 150)))
  await p.goto('http://localhost:14085/', { timeout: 20000 }).catch(() => {})
  // сервер уже слушает 14085, но список у него старый — перезапускаем с новым
  await b.close()
})()
