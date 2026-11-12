// v78_only_group.js — ТОЛЬКО маленькая красная плоскость в группе сияния
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.12
    g.update()
  })
  await sleep(1500)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const meteo = w.meteorPool[0].mesh
    const V = g.player.pos.constructor
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    const p = new meteo.constructor(meteo.geometry, mat)
    p.scale.set(2, 10, 1)              // 220×50
    p.position.set(0, 2, -120)         // локально: перед камерой чуть выше
    p.quaternion.copy(g.camera.quaternion)
    w.aurora.add(p)
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    w.aurora.remove(p)
    mat.dispose()
    return d
  })
  fs.writeFileSync('/tmp/v78_only_group.jpg', Buffer.from(r.split(',')[1], 'base64'))
  await browser.close()
  console.log('done')
}
main().catch(e => { console.error(e); process.exit(1) })
