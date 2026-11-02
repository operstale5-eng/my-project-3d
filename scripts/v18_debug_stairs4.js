// Диагностика лестницы v2: полные логи + вариации клавиш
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
    // бессмертие
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const t = g.world.towns.find(t => t.name === 'КАМЕНКА')
    const b = t.buildings.find(b => b.type === 'twostory')
    const inner = g.world.lootSpots.filter(s =>
      Math.abs(s.x - b.cx) < b.w / 2 && Math.abs(s.z - b.cz) < b.d / 2)
    const ground = inner.reduce((a, s) => (s.y < a.y ? s : a))
    const baseY = ground.y - 0.4
    const stairX = b.cx - b.w / 2 + 0.7
    const stairZ = b.cz + b.d / 2 - 0.5
    const info = { baseY, stairX, stairZ, door: b.doorSide, cx: b.cx, cz: b.cz, w: b.w, d: b.d, samples: [] }
    pl.pos.set(stairX, baseY + 0.6, stairZ - 0.25)
    pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = 0
    pl.crouched = false; pl.prone = false
    pl.keys['KeyW'] = true
    return new Promise(resolve => {
      const iv = setInterval(() => {
        info.samples.push([
          pl.pos.x.toFixed(2), pl.pos.y.toFixed(2), pl.pos.z.toFixed(2),
          'st=' + pl.state, pl.crouched ? 'crou' : pl.prone ? 'prone' : 'stand',
          'sw=' + (pl.switchTimer || 0).toFixed(2), 'heal=' + (pl.healTimer || 0).toFixed(2),
          'reload=' + (pl.reloadTimer || 0).toFixed(2), 'cd=' + (pl.fireCooldown || 0).toFixed(2),
          'phase=' + g.phase,
        ])
      }, 600)
      setTimeout(() => {
        clearInterval(iv)
        pl.keys['KeyW'] = false
        // вторая попытка: прыжок (Space) + W
        pl.keys['KeyW'] = true
        pl.keys['Space'] = true
        setTimeout(() => {
          pl.keys['Space'] = false
          setTimeout(() => {
            pl.keys['KeyW'] = false
            resolve(info)
          }, 2500)
        }, 300)
      }, 5000)
    })
  })
  console.log(JSON.stringify({ baseY: +out.baseY.toFixed(2), stairX: +out.stairX.toFixed(2), stairZ: +out.stairZ.toFixed(2), door: out.door, cx: +out.cx.toFixed(1), cz: +out.cz.toFixed(1), w: +out.w.toFixed(1), d: +out.d.toFixed(1) }))
  for (const s of out.samples) console.log(s.join(' | '))
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
