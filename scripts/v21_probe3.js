// Список транспорта/объектов у моста Р-1 + проба на высоте колёс
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    // весь транспорт на полосе моста (|perp| < 12)
    const vehs = []
    for (const v of g.vehicles.vehicles) {
      const d = (v.pos.x + 520) * ux + (v.pos.z - 480) * uz
      const p = (v.pos.x + 520) * -uz + (v.pos.z - 480) * ux
      if (d > 60 && d < 520 && Math.abs(p) < 12) {
        vehs.push({ kind: v.kind, d: +d.toFixed(1), p: +p.toFixed(1), y: +v.pos.y.toFixed(2), hp: v.hp, occupied: !!v.occupied, bot: !!v.botDriver })
      }
    }
    // лучи на высоте 8.45 (ниже 8.7, выше колёс) вдоль d=250..280
    const yaw = Math.atan2(ux, uz)
    const low = {}
    for (const d of [252, 256, 260, 264, 268, 272]) {
      const x = A.x + ux * d, z = A.z + uz * d
      low['d' + d] = g.probeRay(x, 8.45, z, Math.sin(yaw), 0, Math.cos(yaw), 16)
    }
    return { vehs, low }
  })
  console.log('ТРАНСПОРТ НА МОСТУ:', JSON.stringify(out.vehs, null, 1))
  console.log('ЛУЧИ h=8.45:', JSON.stringify(out.low, null, 1))
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
