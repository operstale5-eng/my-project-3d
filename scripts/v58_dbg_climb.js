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
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    for (const b of g.bots.bots) if (b.alive) { b.pos.set(500, 40, 500); b.state = 'roam'; b.target = null; b.stateTimer = 999 }
    const p = g.player
    p.setState('ground')
    p.hp = 100
    p.pos.set(138.6, window.__terr(138.6, 526.3) + 0.05, 526.3)
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = -Math.PI / 2
    p.pitch = 0
    p.keys['KeyW'] = true
    const log = []
    for (let i = 0; i < 120; i++) {
      g.update()
      if (i % 10 === 0) log.push(`f${i}: x=${p.pos.x.toFixed(1)} y=${p.pos.y.toFixed(2)} z=${p.pos.z.toFixed(1)} fl=${window.__fh(p.pos.x, p.pos.z, p.pos.y).toFixed(2)} g=${p.grounded}`)
      if (p.pos.y > 21) break
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    return { log, cn: window.__cn(138.6, 525.3).length, cnFirst: window.__cn(138.6, 525.3).slice(0, 3).map(c => `box(${c.cx},${c.cz},${c.y0}-${c.y1},hx${c.hx},hz${c.hz}${c.stair ? ',stair' : ''})`) }
  })
  console.log('collidersNear(138.6,525.3):', r.cn, r.cnFirst)
  console.log(r.log.join('\n'))
  await browser.close()
}
main().catch(e => { console.error('CRASH:', String(e).slice(0, 300)); process.exit(2) })
