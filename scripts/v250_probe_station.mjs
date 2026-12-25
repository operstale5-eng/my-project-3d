// v250_probe_station.mjs — зонд верхней станции канатки «Зенит»:
// телепорт к станции B, скриншоты с 3 ракурсов + инфо о кабинках.
// Запуск: сначала python3 -m http.server 8099 -d desktop-web,
// затем node scripts/v250_probe_station.mjs
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=3', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.click('text=НАЧАТЬ МАТЧ')
// ждём мир: до 5 минут, чек каждые 3 с; готово когда есть cable+player
let ready = false
for (let i = 0; i < 100 && !ready; i++) {
  await new Promise(r => setTimeout(r, 3000))
  ready = await page.evaluate(() => {
    const g = window.__game
    return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane'))
  }).catch(() => false)
  if (i % 10 === 0) console.log(`wait ${i * 3}s ready=${ready}`)
}
console.log('мир готов:', ready)
await new Promise(r => setTimeout(r, 5000))
// телепорт к станции B (Обсерватория): станция в районе (-105,-385)
try {
  await page.evaluate(() => {
    const g = window.__game
    g.player.pos.set(-95, 30, -355)
    g.player.vel.set(0, 0, 0)
  })
} catch (e) { console.log('teleport err:', String(e).slice(0, 120)) }
await new Promise(r => setTimeout(r, 4000))
const info = await page.evaluate(() => {
  const g = window.__game
  const cab = g.cable?.cabins?.map((c, i) => ({
    i, d: Math.round(c.d), side: c.side,
    pos: [Math.round(c.mesh.position.x), Math.round(c.mesh.position.y), Math.round(c.mesh.position.z)],
    visible: c.mesh.visible
  }))
  return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, cabins: cab, phase: g.phase }
}).catch(e => ({ err: String(e) }))
console.log('CABINS:', JSON.stringify(info.cabins))
console.log('calls:', info.calls, 'tris:', info.tris)
fs.mkdirSync('/tmp/render', { recursive: true })
// 3 ракурса вокруг станции B
const angles = [
  { name: 'B_south', px: -95, pz: -352, tx: -120, tz: -395, ty: 24 },
  { name: 'B_east', px: -60, pz: -385, tx: -110, tz: -390, ty: 24 },
  { name: 'B_north', px: -105, pz: -430, tx: -105, tz: -380, ty: 24 },
]
for (const a of angles) {
  await page.evaluate((a) => {
    const g = window.__game
    g.camera.position.set(a.px, 28, a.pz)
    g.camera.lookAt(a.tx, a.ty, a.tz)
  }, a)
  await new Promise(r => setTimeout(r, 2500))
  await page.screenshot({ path: `/tmp/render/station_${a.name}.png` })
  console.log('shot', a.name)
}
await browser.close()
console.log('DONE')
