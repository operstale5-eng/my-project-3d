// v78_true.js — настоящий конвейер (g.update→composer): 3 красных объекта разом
// A: плоскость-ребёнок scene; B: дуга с красным материалом; C: плоскость в группе сияния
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
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.30
    g.update()
  })
  await sleep(1200)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const meteo = w.meteorPool[0].mesh
    // A: плоскость в scene (сбоку влево)
    const matA = new meteo.material.constructor({ color: 0xff0000 })
    const pA = new meteo.constructor(meteo.geometry, matA)
    pA.scale.set(1.5, 8, 1)
    pA.position.set(0, 6, -150).add(g.camera.position)
    pA.quaternion.copy(g.camera.quaternion)
    pA.position.x -= 40
    g.scene.add(pA)
    // C: плоскость в группе сияния (сбоку вправо)
    const matC = new meteo.material.constructor({ color: 0xff0000 })
    const pC = new meteo.constructor(meteo.geometry, matC)
    pC.scale.set(1.5, 8, 1)
    pC.position.set(40, 6, -150)
    pC.quaternion.copy(g.camera.quaternion)
    w.aurora.add(pC)
    // B: дуги в красный
    const save = w.aurora.children.map(m => m.material)
    for (const mesh of w.aurora.children) mesh.material = new save[0].constructor({ color: 0xff0000 })
    g.update()   // НАСТОЯЩИЙ рендер (композер)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    // вернуть как было
    g.scene.remove(pA)
    w.aurora.remove(pC)
    matA.dispose(); matC.dispose()
    w.aurora.children.forEach((mesh, i) => { mesh.material.dispose?.(); mesh.material = save[i] })
    g.update()
    return { data: d }
  })
  fs.writeFileSync('/tmp/v78_true.jpg', Buffer.from(r.data.split(',')[1], 'base64'))
  await browser.close()
  console.log('true pipeline shot done')
}
main().catch(e => { console.error(e); process.exit(1) })
