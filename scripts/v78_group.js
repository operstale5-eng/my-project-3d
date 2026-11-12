// v78_group.js — красная плоскость ВНУТРИ группы сияния vs отдельно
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
    const out = {}
    out.groupPos = w.aurora.position.toArray().map(x => Math.round(x * 10) / 10)
    out.groupRotY = Math.round(w.aurora.rotation.y * 1000) / 1000
    out.groupVis = w.aurora.visible
    out.camPos = g.camera.position.toArray().map(x => Math.round(x))
    out.groupWorld = w.aurora.matrixWorld.elements.slice(12, 15).map(x => Math.round(x))
    // красная плоскость как ребёнок группы, y=165 (как дуга)
    const meteo = w.meteorPool[0].mesh
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    const plane = new meteo.constructor(meteo.geometry, mat)
    plane.scale.set(8, 40, 1)   // 880×200 — как дуга
    plane.position.y = 165      // как у дуги
    plane.rotation.y = Math.PI / 2  // повернуть лицом к центру (плоскость смотрит +Z)
    w.aurora.add(plane)
    const save = w.aurora.children.map(m => m.material)
    for (const mesh of w.aurora.children) if (mesh !== plane) mesh.material = new save[0].constructor({ color: 0xff0000 })
    // скрыть всё кроме группы
    const restore = []
    for (const c of g.scene.children) if (c !== w.aurora) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    for (const mesh of w.aurora.children) if (mesh !== plane) { mesh.material.dispose?.(); mesh.material = save[0] }
    w.aurora.remove(plane)
    mat.dispose()
    out.redDataURL = d.length
    return out
  })
  fs.writeFileSync('/tmp/v78_group.json', JSON.stringify(r))
  // отдельно сохранить сам кадр
  const r2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const meteo = w.meteorPool[0].mesh
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    const plane = new meteo.constructor(meteo.geometry, mat)
    plane.scale.set(8, 40, 1)
    plane.position.y = 165
    plane.rotation.y = Math.PI / 2
    w.aurora.add(plane)
    const save = w.aurora.children.map(m => m.material)
    for (const mesh of w.aurora.children) if (mesh !== plane) mesh.material = new save[0].constructor({ color: 0xff0000 })
    const restore = []
    for (const c of g.scene.children) if (c !== w.aurora) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    for (const mesh of w.aurora.children) if (mesh !== plane) { mesh.material.dispose?.(); mesh.material = save[0] }
    w.aurora.remove(plane)
    mat.dispose()
    return d
  })
  fs.writeFileSync('/tmp/v78_group.jpg', Buffer.from(r2.split(',')[1], 'base64'))
  console.log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
