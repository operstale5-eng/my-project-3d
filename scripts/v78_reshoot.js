// v78_reshoot.js — пересъёмка ночи: дуги над СЕВЕРОМ (после фикса вращения)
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
    g.matchTime = 340
    g.player.yaw = Math.PI   // север
    g.player.pitch = 0.10
    g.update()
  })
  await sleep(2500)
  const st = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { visible: g.world.aurora.visible, op0: g.world.auroraMats[0].opacity.toFixed(2), rot: g.world.aurora.rotation.y.toFixed(3) }
  })
  console.log('aurora:', JSON.stringify(st))
  await page.screenshot({ path: '/home/z/my-project/download/v78_aurora.jpg', quality: 72, type: 'jpeg' })
  // светлячки: взгляд в поле от спавна ЛУГОВОЕ (не на дома)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 4.9; g.player.pitch = -0.04
    g.update()
  })
  await sleep(1800)
  await page.screenshot({ path: '/home/z/my-project/download/v78_fireflies.jpg', quality: 72, type: 'jpeg' })
  await browser.close()
  console.log('done')
}
main().catch(e => { console.error(e); process.exit(1) })
