// v252_opt_measure.mjs — замер сцены ДО/ПОСЛЕ оптимизаций: draw calls,
// меши, трисы по группам (SF-пропсы/природа/город/транспорт), память.
// renderOff против OOM; метрики — по scene.traverse.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 150)))
page.on('console', m => { const t = m.text(); if (/^\[(ikar|mi8|v252|nature|forest)/.test(t)) console.log('[pg]', t.slice(0, 120)) })
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=3&mode=winter', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.click('text=НАЧАТЬ МАТЧ')
let ready = false
for (let i = 0; i < 100 && !ready; i++) {
  await new Promise(r => setTimeout(r, 3000))
  ready = await page.evaluate(() => {
    const g = window.__game
    return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane'))
  }).catch(() => false)
}
console.log('мир готов:', ready)
// подождать SF-пропсы (грузятся пулом после мира)
await new Promise(r => setTimeout(r, 12000))

const stats = await page.evaluate(() => {
  const g = window.__game
  const groups = {}
  const T = window.__THREE
  let totalMeshes = 0, totalTris = 0
  g.scene.traverse(m => {
    if (!m.isMesh && !m.isInstancedMesh) return
    const geo = m.geometry
    const tris = geo ? Math.round((geo.index ? geo.index.count : (geo.attributes?.position?.count ?? 0)) / 3) * (m.isInstancedMesh ? Math.max(1, m.count) : 1) : 0
    totalMeshes++
    totalTris += tris
    // группировка: имя корня
    let root = m
    while (root.parent && root.parent !== g.scene) root = root.parent
    const key = root.name || root.type
    const gr = groups[key] || (groups[key] = { meshes: 0, tris: 0 })
    gr.meshes++
    gr.tris += tris
  })
  const top = Object.entries(groups).map(([k, v]) => ({ k, ...v })).sort((a, b) => b.meshes - a.meshes).slice(0, 22)
  return { totalMeshes, totalTris, top, calls: g.renderer.info.render.calls, mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('=== МЕТРИКИ СЦЕНЫ (lite=3, зима):')
console.log(JSON.stringify(stats, null, 1).slice(0, 3600))
fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v252_metrics.json', JSON.stringify(stats, null, 1))
await browser.close()
console.log('DONE')
