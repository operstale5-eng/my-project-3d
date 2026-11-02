// Диагностика лестницы: стоим на ступени 1, идём на север — что происходит
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // Каменка, первый twostory — как в аудите
    const t = g.world.towns.find(t => t.name === 'КАМЕНКА')
    const b = t.buildings.find(b => b.type === 'twostory')
    const inner = g.world.lootSpots.filter(s =>
      Math.abs(s.x - b.cx) < b.w / 2 && Math.abs(s.z - b.cz) < b.d / 2)
    const ground = inner.reduce((a, s) => (s.y < a.y ? s : a))
    const baseY = ground.y - 0.4
    const stairX = b.cx - b.w / 2 + 0.7
    const stairZ = b.cz + b.d / 2 - 0.5
    const log = { baseY, stairX, stairZ, b: { cx: b.cx, cz: b.cz, w: b.w, d: b.d, side: b.doorSide }, samples: [] }
    window.__keepAlive = setInterval(() => { if (pl.state !== 'dead') pl.hp = 100 }, 250)
    pl.pos.set(stairX, baseY + 0.6, stairZ - 0.25)
    pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = 0
    pl.keys['KeyW'] = true
    return new Promise(resolve => {
      const iv = setInterval(() => {
        log.samples.push([pl.pos.x.toFixed(2), pl.pos.y.toFixed(2), pl.pos.z.toFixed(2), pl.grounded ? 'g' : 'air'])
      }, 500)
      setTimeout(() => {
        clearInterval(iv)
        clearInterval(window.__keepAlive)
        pl.keys['KeyW'] = false
        resolve(log)
      }, 6000)
    })
  })
  console.log('baseY=' + out.baseY.toFixed(2), 'stair=(' + out.stairX.toFixed(1) + ',' + out.stairZ.toFixed(1) + ')',
    'b=' + JSON.stringify(out.b))
  for (const s of out.samples) console.log(s.join(' | '))
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
