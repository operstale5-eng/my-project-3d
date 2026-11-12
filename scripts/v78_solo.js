// v78_solo.js — соло-рендер сияния: остальное скрыто + вариант без depthTest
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
  // скрыть всё, кроме сияния; opacity=1
  await page.evaluate(() => {
    const g = window.__gameRef.current
    for (const c of g.scene.children) if (c !== g.world.aurora) c.userData._v = c.visible, c.visible = false
    for (const m of g.world.auroraMats) m.opacity = 1
    g.renderer.render(g.scene, g.camera)
  })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v78_solo.jpg', quality: 90, type: 'jpeg' })
  // вернуть всё
  await page.evaluate(() => {
    const g = window.__gameRef.current
    for (const c of g.scene.children) if (c.userData._v !== undefined) c.visible = c.userData._v, delete c.userData._v
    g.update()
  })
  await sleep(300)
  // вариант: depthTest=false, всё на месте
  await page.evaluate(() => {
    const g = window.__gameRef.current
    for (const m of g.world.auroraMats) { m.opacity = 1; m.depthTest = false }
    g.renderer.render(g.scene, g.camera)
  })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v78_nodepth.jpg', quality: 90, type: 'jpeg' })
  await browser.close()
  console.log('shots done')
}
main().catch(e => { console.error(e); process.exit(1) })
