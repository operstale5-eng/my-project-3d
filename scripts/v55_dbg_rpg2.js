const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 300)))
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
    const py = window.__terr(-84, 260) + 0.02
    const by = window.__terr(-84, 226.5)
    p.pos.set(-84, py, 260)
    p.yaw = 0
    p.pitch = -Math.atan2(py + 1.6 - (by + 1.0), 260 - 226.5)
    if (b) { b.pos.set(-84, by, 226.5); b.state = 'ground'; b.hp = 200; b.target = null }
    const eye = p.eyePos()
    const look = p.lookDir()
    p.tryFire()
    const trace = []
    for (let i = 0; i < 40; i++) {
      g.update()
      const rk = g.rockets[0]
      trace.push(`f${i}: r=${g.rockets.length}${rk ? ' p=' + rk.mesh.position.x.toFixed(1)+","+rk.mesh.position.y.toFixed(1)+","+rk.mesh.position.z.toFixed(1) + ' v=' + rk.vel.length().toFixed(1) : ''} botHp=${b ? b.hp : '-'}`)
    }
    const out = {
      eye: eye.x.toFixed(1) + ',' + eye.y.toFixed(1) + ',' + eye.z.toFixed(1),
      look: look.x.toFixed(3) + ',' + look.y.toFixed(3) + ',' + look.z.toFixed(3),
      py: py.toFixed(2), by: by.toFixed(2),
      bot: b ? b.hp : 'none',
      shotsFired: p.stats.shotsFired, shotsHit: p.stats.shotsHit,
      trace: trace.slice(0, 24),
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
