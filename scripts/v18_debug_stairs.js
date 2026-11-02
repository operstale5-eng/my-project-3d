// Диагностика лестницы КАМЕНКА: почему игрок не поднимается
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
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

  const setup = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    for (const t of g.world.towns) {
      const b = t.buildings.find(b => b.type === 'twostory')
      if (b) return { tn: t.name, cx: b.cx, cz: b.cz, w: b.w, d: b.d, rot: b.rot }
    }
    return null
  })
  console.log('Здание:', JSON.stringify(setup))

  // сэмплируем floorHeight вдоль линии лестницы (имитируем рейкаст вниз
  // через позицию игрока: floorHeight(x, z, y) — экспортирована в world)
  const probe = await page.evaluate(setup => {
    const g = window.__gameRef.current
    const pl = g.player
    const log = []
    // телепорт на основание лестницы
    const sx = setup.cx - setup.w / 2 + 1.1
    const sz = setup.cz + setup.d / 2 - 1.3
    pl.pos.set(sx, 30, sz); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = 0
    // ждём оседания
    return new Promise(resolve => setTimeout(() => {
      log.push(['после оседания', pl.pos.x.toFixed(2), pl.pos.y.toFixed(2), pl.pos.z.toFixed(2), 'state', pl.state, 'grounded', pl.grounded])
      pl.keys['KeyW'] = true
      const iv = setInterval(() => {
        log.push([((performance.now() / 1000) % 100).toFixed(1), pl.pos.x.toFixed(2), pl.pos.y.toFixed(2), pl.pos.z.toFixed(2), 'g', pl.grounded ? 1 : 0])
      }, 700)
      setTimeout(() => {
        clearInterval(iv)
        pl.keys['KeyW'] = false
        resolve(log)
      }, 8000)
    }, 800))
  }, setup)
  for (const row of probe) console.log(row.join(' | '))

  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
