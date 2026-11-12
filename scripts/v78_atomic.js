// v78_atomic.js — атомарные кадры (render→toDataURL в одном evaluate):
// A: сцена как есть; B: только сияние; C: только сияние+depthTest:false;
// D: сияние+купол; E: сияние+купол+облака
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
  const shot = fn => page.evaluate(f => {
    const g = window.__gameRef.current
    const cv = g.renderer.domElement
    const restore = []
    if (f.hide) {
      for (const c of g.scene.children) {
        if (f.hide === 'AURORA_ONLY' ? c === g.world.aurora : false) continue
        if (f.keepList && f.keepList.includes(c.uuid)) continue
        restore.push([c, c.visible]); c.visible = false
      }
    }
    if (f.showList) {
      for (const c of g.scene.children) if (!f.showList.includes(c.uuid)) { restore.push([c, c.visible]); c.visible = false }
    }
    if (f.depthOff) for (const m of g.world.auroraMats) m.depthTest = false
    if (f.op1) for (const m of g.world.auroraMats) m.opacity = 1
    g.renderer.render(g.scene, g.camera)
    const data = cv.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    if (f.depthOff) for (const m of g.world.auroraMats) m.depthTest = true
    if (f.op1) { g.update() }
    return data
  }, fn)

  const A = await shot({})                                   // сцена как есть
  const B = await shot({ hide: 'AURORA_ONLY' })              // только сияние
  const C = await shot({ hide: 'AURORA_ONLY', depthOff: true })
  const D = await shot({ showList: null })                   // не используется
  fs.writeFileSync('/tmp/v78_atomic_A.jpg', Buffer.from(A.split(',')[1], 'base64'))
  fs.writeFileSync('/tmp/v78_atomic_B.jpg', Buffer.from(B.split(',')[1], 'base64'))
  fs.writeFileSync('/tmp/v78_atomic_C.jpg', Buffer.from(C.split(',')[1], 'base64'))
  // E: сияние + купол неба (показать только их)
  const E = await page.evaluate(() => {
    const g = window.__gameRef.current
    const keep = [g.world.aurora.uuid, g.world.skyMesh.uuid]
    const restore = []
    for (const c of g.scene.children) if (!keep.includes(c.uuid)) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const data = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    return data
  })
  fs.writeFileSync('/tmp/v78_atomic_E.jpg', Buffer.from(E.split(',')[1], 'base64'))
  // F: сияние + облака
  const F = await page.evaluate(() => {
    const g = window.__gameRef.current
    const keep = [g.world.aurora.uuid, g.world.clouds.uuid]
    const restore = []
    for (const c of g.scene.children) if (!keep.includes(c.uuid)) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const data = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    return data
  })
  fs.writeFileSync('/tmp/v78_atomic_F.jpg', Buffer.from(F.split(',')[1], 'base64'))
  await browser.close()
  console.log('atomic shots done')
}
main().catch(e => { console.error(e); process.exit(1) })
