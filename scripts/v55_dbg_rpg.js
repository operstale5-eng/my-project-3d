const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    p.inv.slots[0].weaponId = 'rpg7'
    p.inv.activeSlot = 0
    p.inv.slots[0].mag = 1
    p.inv.ammo['rocket'] = 5
    p.fireCooldown = 0
    p.reloadTimer = 0
    const b = g.bots.bots.find(x => x.alive)
    p.pos.set(-84, 2.2, 260)
    p.yaw = 0
    p.pitch = -0.02
    if (b) { b.pos.set(-84, 2.2, 226.5); b.state = 'ground'; b.hp = 200; b.target = null }
    const hp0 = b ? b.hp : 0
    const eye = p.eyePos()
    p.tryFire()
    const trace = []
    for (let i = 0; i < 40; i++) {
      g.update()
      const rk = g.rockets[0]
      if (i < 6 || !rk) trace.push(`f${i}: rockets=${g.rockets.length}${rk ? ' pos=' + rk.pos.x.toFixed(1) + ',' + rk.pos.y.toFixed(1) + ',' + rk.pos.z.toFixed(1) : ''}`)
    }
    const out = {
      eye: { x: eye.x.toFixed(1), y: eye.y.toFixed(1), z: eye.z.toFixed(1) },
      lookDir: (() => { const d = p.lookDir(); return d.x.toFixed(2) + ',' + d.y.toFixed(2) + ',' + d.z.toFixed(2) })(),
      botAlive: b ? b.alive : null,
      botHp: b ? b.hp : null,
      dmg: b ? hp0 - b.hp : null,
      shotsFired: p.stats.shotsFired, shotsHit: p.stats.shotsHit,
      terr260: window.__terr(-84, 260).toFixed(2),
      terr240: window.__terr(-84, 240).toFixed(2),
      terr230: window.__terr(-84, 230).toFixed(2),
      trace,
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
