// Отладка: почему выстрел с моста не попадает в бота
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 300)))
  // НАСТОЯЩИЙ rAF — как в live_check страница A
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.clock.getDelta = () => 1 / 60 // (не важно: кадры идут настоящим rAF)
    g.phase = 'playing'
    g.player.setState('ground')
    g.player.hp = 100
    g.player.inv.slots[0] = { weaponId: 'awm', mag: 5, att: [] }
    g.player.inv.activeSlot = 0
    const px = -315, pz = 290.8, py = 6.6
    const bx = px + 0.735 * 30, bz = pz - 0.678 * 30
    g.player.pos.set(px, py, pz)
    g.vehicles.vehicles.forEach((v, i) => { v.pos.set(5000 + i * 30, -60, 5000) })
    const bot = g.bots.bots.find(b => b.alive)
    bot.hp = 100; bot.vestLevel = 0; bot.helmetLevel = 0
    bot.pos.set(bx, py, bz)
    bot.state = 'camp'
    const dx = bx - px, dz = bz - pz
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.052 // ниже на величину отдачи АВМ (она до выстрела)

    const log = []
    window.__dbg = log
    // шпионим
    const origFH = g.fireHitscan.bind(g)
    g.fireHitscan = function (w, dir, origin, fromPlayer, eff) {
      log.push(`fireHitscan w=${w.id} from=${fromPlayer} origin=(${origin.x.toFixed(1)},${origin.y.toFixed(1)},${origin.z.toFixed(1)}) dir=(${dir.x.toFixed(2)},${dir.y.toFixed(2)},${dir.z.toFixed(2)})`)
      const r = origFH(w, dir, origin, fromPlayer, eff)
      log.push(`fireHitscan done`)
      return r
    }
    const origDB = g.bots.damageBot.bind(g.bots)
    g.bots.damageBot = function (b, dmg, head, killer, weapon) {
      const r = origDB(b, dmg, head, killer, weapon)
      log.push(`damageBot ${b.name} dmg=${dmg.toFixed(0)} hp=${b.hp.toFixed(0)} killed=${r.killed}`)
      return r
    }
    const eye = g.player.eyePos()
    const botEye = g.player.pos.clone().set(bx, py + 1.4, bz)
    const out = {
      onShotType: typeof g.player.onShot,
      losBots: g.bots.los(eye, botEye),
      shotsFired0: g.player.stats.shotsFired,
    }
    out.fireRet = g.player.tryFire()
    out.botHp = bot.hp
    out.hitMarkerT = g.hitMarkerT
    out.shotsFired = g.player.stats.shotsFired
    out.shotsHit = g.player.stats.shotsHit
    out.log = log
    return out
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}

main().catch(e => { console.error(e); process.exit(1) })
