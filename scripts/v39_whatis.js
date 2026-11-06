const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await sleep(4000) // боты приземлятся, лут заспавнится
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = (x, z, r) => {
      const loot = g.loot.entities.filter(e => Math.hypot(e.pos.x - x, e.pos.z - z) < r)
        .map(e => ({ id: e.item.id, x: +e.pos.x.toFixed(0), z: +e.pos.z.toFixed(0), y: +e.pos.y.toFixed(1) }))
      const veh = (g.vehicles.list ?? g.vehicles.vehicles ?? []).filter(v => Math.hypot(v.pos.x - x, v.pos.z - z) < r)
        .map(v => ({ kind: v.kind, x: +v.pos.x.toFixed(0), z: +v.pos.z.toFixed(0) }))
      return { loot, veh }
    }
    return {
      atRoad1: near(-353, 40, 25),
      atRoad2: near(-350, -12, 25),
      atRoad3: near(-341, -45, 25),
    }
  })
  console.log(JSON.stringify(info, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
