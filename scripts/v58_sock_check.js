const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const s = g.world.parkAnim.towerSock
    if (!s) return { exists: false }
    // в сцене? (виден, не в staticRoot-клее)
    let inScene = false, cur = s.parent
    while (cur) { if (cur === g.scene) { inScene = true; break } cur = cur.parent }
    const y0 = s.position.y
    const yawA = s.rotation.y, yawB = s.rotation.y
    const r1 = {
      exists: true, inScene, x: +s.position.x.toFixed(1), y: +y0.toFixed(2), z: +s.position.z.toFixed(1),
      visible: s.visible, children: s.children.length,
    }
    // анимация: 1 с апдейтов — шарнир повернулся по ветру?
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cone0 = g.world.parkAnim.towerSockCone.rotation.z
    for (let i = 0; i < 40; i++) g.update()
    g.clock.getDelta = orig
    return { ...r1, yawAfter: +s.rotation.y.toFixed(3), sagAfter: +g.world.parkAnim.towerSockCone.rotation.z.toFixed(3), cone0: +cone0.toFixed(3) }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', String(e).slice(0, 300)); process.exit(2) })
