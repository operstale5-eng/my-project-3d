// v78_two_renders.js — прямой рендер vs полный update(): оба кадра + calls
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
    const matA = new meteo.material.constructor({ color: 0xff0000 })
    const pA = new meteo.constructor(meteo.geometry, matA)
    pA.scale.set(1.5, 8, 1)
    pA.position.set(-40, 6, -150).add(g.camera.position)
    pA.quaternion.copy(g.camera.quaternion)
    g.scene.add(pA)
    const matC = new meteo.material.constructor({ color: 0xff0000 })
    const pC = new meteo.constructor(meteo.geometry, matC)
    pC.scale.set(1.5, 8, 1)
    pC.position.set(40, 6, -150)
    pC.quaternion.copy(g.camera.quaternion)
    w.aurora.add(pC)
    const save = w.aurora.children.map(m => m.material)
    for (const mesh of w.aurora.children) mesh.material = new save[0].constructor({ color: 0xff0000 })
    const out = {}
    g.renderer.info.autoReset = false
    // 1) прямой рендер
    g.renderer.info.reset()
    g.renderer.render(g.scene, g.camera)
    out.callsDirect = g.renderer.info.render.calls
    out.trisDirect = g.renderer.info.render.triangles
    out.dataDirect = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    // 2) полный update (внутри свой render)
    g.renderer.info.reset()
    g.update()
    out.callsUpdate = g.renderer.info.render.calls
    out.trisUpdate = g.renderer.info.render.triangles
    out.dataUpdate = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    g.renderer.info.autoReset = true
    // вернуть
    g.scene.remove(pA)
    w.aurora.remove(pC)
    matA.dispose(); matC.dispose()
    w.aurora.children.forEach((mesh, i) => { mesh.material.dispose?.(); mesh.material = save[i] })
    g.update()
    return out
  })
  fs.writeFileSync('/tmp/v78_r_direct.jpg', Buffer.from(r.dataDirect.split(',')[1], 'base64'))
  fs.writeFileSync('/tmp/v78_r_update.jpg', Buffer.from(r.dataUpdate.split(',')[1], 'base64'))
  console.log(JSON.stringify({ callsDirect: r.callsDirect, trisDirect: r.trisDirect, callsUpdate: r.callsUpdate, trisUpdate: r.trisUpdate }))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
