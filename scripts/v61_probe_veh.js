// v61_probe_veh.js: проверка — работает ли куллинг техники по-честному
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(0, window.__terr(0, 0) + 0.1, 0)
    g.debugSkipRender = true
  })
  await sleep(3000)
  const info = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.pos.set(-780, window.__terr(-780, -780) + 1.7, -780)
    await new Promise(r => setTimeout(r, 400))
    const fogFar = g.scene.fog ? g.scene.fog.far : -1
    const cull = Math.sqrt(g.vehicles.cullDistSq)
    const rows = g.vehicles.vehicles.filter(v => !v.destroyed && !v.occupied)
      .map(v => ({ d: Math.round(Math.hypot(v.pos.x + 780, v.pos.z + 780)), vis: v.mesh.visible }))
      .sort((a, b) => a.d - b.d)
    const wrong = rows.filter(r => (r.d < cull && !r.vis) || (r.d >= cull && r.vis))
    return { fogFar, cull: Math.round(cull), total: rows.length, wrong: wrong.length, sample: rows.slice(0, 6), farthest: rows[rows.length - 1] }
  })
  console.log('fog.far =', info.fogFar, '| cullDist =', info.cull, '| техники:', info.total)
  console.log('ближние:', JSON.stringify(info.sample), '| дальняя:', JSON.stringify(info.farthest))
  console.log('НАРУШЕНИЙ куллинга (видимость != правилу дистанции):', info.wrong)
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
