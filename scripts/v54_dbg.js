const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 150)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && p.state !== 'ground'; i++) g.update()
    // ставим игрока на 8-ю ступень маршa 1
    p.pos.set(60, 8.3 + 0.3 + 0.32 * 9, 361.35)
    p.vel.set(0, 0, 0); p.grounded = true
    p.keys['KeyW'] = true
    p.yaw = 0; p.pitch = 0
    const log = []
    for (let f = 0; f < 30; f++) {
      p.yaw = 0
      g.update()
      if (f % 5 === 0) log.push(`f${f}: y=${p.pos.y.toFixed(2)} z=${p.pos.z.toFixed(2)} state=${p.state} hp=${p.hp.toFixed(0)}`)
    }
    p.keys['KeyW'] = false
    // ручная диагностика: floor/resolve на месте застревания
    const diag = {
      pos: { y: p.pos.y.toFixed(2), z: p.pos.z.toFixed(2) },
      floor: window.__gameRef.current ? null : null,
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { log, diag, finalY: p.pos.y, finalZ: p.pos.z }
  })
  console.log(out.log.join('\n'))
  console.log('final:', out.finalY.toFixed(2), out.finalZ.toFixed(2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
