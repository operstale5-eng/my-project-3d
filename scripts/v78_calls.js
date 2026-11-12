// v78_calls.js — рисует ли renderer дуги? (info.render.calls при соло)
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
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const out = {}
    // скрыть всё кроме сияния
    const restore = []
    for (const c of g.scene.children) if (c !== w.aurora) { restore.push([c, c.visible]); c.visible = false }
    const r0 = g.renderer.info.render.calls
    g.renderer.info.autoReset = false
    g.renderer.info.reset()
    g.renderer.render(g.scene, g.camera)
    out.soloCalls = g.renderer.info.render.calls
    out.soloTris = g.renderer.info.render.triangles
    g.renderer.info.autoReset = true
    for (const [c, v] of restore) c.visible = v
    // точные дистанции вершин первой дуги
    const m = w.aurora.children[0]
    m.updateMatrixWorld(true)
    const camP = g.camera.position
    const pos = m.geometry.attributes.position
    const v3 = new (g.player.pos.constructor)()
    let dMin = 1e9, dMax = -1e9
    for (let i = 0; i < pos.count; i++) {
      v3.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      const d = v3.distanceTo(camP)
      if (d < dMin) dMin = d; if (d > dMax) dMax = d
    }
    out.dMin = Math.round(dMin); out.dMax = Math.round(dMax)
    out.camNear = g.camera.near; out.camFar = g.camera.far
    // bounding sphere меша
    m.geometry.computeBoundingSphere()
    out.bs = { r: Math.round(m.geometry.boundingSphere.radius), c: m.geometry.boundingSphere.center.toArray().map(x => Math.round(x)) }
    // в экранном ли меш вообще: frustum
    g.camera.updateMatrixWorld(true)
    m.geometry.boundingSphere.applyMatrix4(m.matrixWorld)
    out.inFrustum = g.camera.frustum?.containsSphere ? 'n/a' : 'n/a'
    return out
  })
  console.log(JSON.stringify(r))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
