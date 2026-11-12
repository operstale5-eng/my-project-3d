// v78_raf.js — красная плоскость в группе сияния, рендерит ИГРОВОЙ цикл (RAF)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  console.log('1: goto')
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  console.log('2: loaded, sleep 18s')
  await sleep(18000)
  console.log('3: click СВОБОДНЫЙ МИР')
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  console.log('4: playing')
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.12
    g.update()
  })
  await sleep(1200)
  console.log('5: add plane')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const meteo = w.meteorPool[0].mesh
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    const p = new meteo.constructor(meteo.geometry, mat)
    p.scale.set(2, 10, 1)
    p.position.set(0, 2, -120)
    p.quaternion.copy(g.camera.quaternion)
    w.aurora.add(p)
    window.__testPlane = p
  })
  console.log('6: sleep RAF 1.2s')
  await sleep(1200)
  console.log('7: screenshot')
  await page.screenshot({ path: '/tmp/v78_raf.jpg', quality: 85, type: 'jpeg' })
  console.log('8: cleanup')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = window.__testPlane
    if (p) { g.world.aurora.remove(p); p.material.dispose?.() }
  })
  await browser.close()
  console.log('raf shot done')
}
main().catch(e => { console.error(e); process.exit(1) })
