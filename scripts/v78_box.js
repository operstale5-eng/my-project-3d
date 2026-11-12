// v78_box.js — красный бокс перед камерой vs дуга: работает ли конвейер
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.12
    g.update()
  })
  await sleep(2000)
  const shot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    // используем BoxGeometry от... возьмём bounding-геометрию: проще —
    // существующий PlaneGeometry из метеоров увеличим
    const meteoGeo = w.meteorPool[0].mesh.geometry // PlaneGeometry(110,5)
    const M = w.meteorPool[0].mat.constructor
    const mat = new M({ color: 0xff0000 })
    const plane = new w.meteorPool[0].mesh.constructor(meteoGeo, mat)
    plane.scale.set(6, 60, 1) // 660×300 перед камерой
    // позиция: перед камерой на 400
    const cam = g.camera
    const dir = new (g.player.pos.constructor)(0, 0, -1).applyQuaternion(cam.quaternion)
    plane.position.copy(cam.position).addScaledVector(dir, 400)
    plane.quaternion.copy(cam.quaternion)
    g.scene.add(plane)
    // скрыть всё кроме плоскости
    const restore = []
    for (const c of g.scene.children) if (c !== plane) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    g.scene.remove(plane)
    mat.dispose()
    return d
  })
  fs.writeFileSync('/tmp/v78_box.jpg', Buffer.from(shot.split(',')[1], 'base64'))
  await browser.close()
  console.log('box shot done')
}
main().catch(e => { console.error(e); process.exit(1) })
