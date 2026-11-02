// Диагностика: почему пуля игрока не попадает в бота/бочку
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

  const out = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const log = []
    // 1) подготовка: оружие + позиция на чистой площадке
    const t = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
    pl.pos.set(t.x + 6, 22.5, t.z + 6); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    pl.inv.activeSlot = 0
    pl.reloadTimer = 0; pl.switchTimer = 0; pl.healTimer = 0; pl.fireCooldown = 0
    log.push(['activeWeapon', pl.activeWeapon().id])

    // 2) бот на луче, как в аудите
    pl.pitch = 0; pl.yaw = 0
    const bot = g.bots.bots.find(b => b.alive && b.state !== 'inplane')
    bot.pos.set(pl.pos.x, pl.pos.y, pl.pos.z - 12)
    bot.mesh.position.copy(bot.pos)
    const eye = pl.eyePos()
    const dir = pl.lookDir()
    log.push(['eye', eye.x.toFixed(2), eye.y.toFixed(2), eye.z.toFixed(2)])
    log.push(['dir', dir.x.toFixed(3), dir.y.toFixed(3), dir.z.toFixed(3)])
    log.push(['bot', bot.pos.x.toFixed(2), bot.pos.y.toFixed(2), bot.pos.z.toFixed(2)])
    log.push(['botState', bot.state])

    // 3) геометрия попадания: тело/голова сферы
    const bodyC = { x: bot.pos.x, y: bot.pos.y + 1.1, z: bot.pos.z }
    const headC = { x: bot.pos.x, y: bot.pos.y + 1.78, z: bot.pos.z }
    // raySphere вручную
    const raySphere = (ox, oy, oz, dx, dy, dz, cx, cy, cz, r) => {
      const lx = cx - ox, ly = cy - oy, lz = cz - oz
      const tca = lx * dx + ly * dy + lz * dz
      if (tca < 0) return -1
      const d2 = lx * lx + ly * ly + lz * lz - tca * tca
      if (d2 > r * r) return -1
      return tca - Math.sqrt(r * r - d2)
    }
    const bHit = raySphere(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, bodyC.x, bodyC.y, bodyC.z, 0.55)
    const hHit = raySphere(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, headC.x, headC.y, headC.z, 0.22)
    log.push(['sphereHit body', bHit.toFixed(2), 'head', hHit.toFixed(2)])

    // 4) что между? рейкаст коллайдеров
    const w = g.world
    const rc = await import('http://localhost:3000/src/lib/game/world.ts').catch(() => null)
    log.push(['importRC', !!rc])
    // если не импортируется — через melee-подобный хак: g exposes?
    // попробуем через эффект: стреляем и смотрим hitMarkerT
    const hpB = bot.hp
    const fired = pl.tryFire()
    log.push(['fired', fired, 'hpB', hpB])
    await new Promise(r => setTimeout(r, 250))
    log.push(['hpA', bot.hp, 'hitMarkerT', g.hitMarkerT.toFixed(2)])
    log.push(['shotsHit', pl.stats.shotsHit, 'dmg', pl.stats.damage])

    // 5) пуля в стену? поставим бота в 6 м и повторим
    bot.hp = 100
    bot.pos.set(pl.pos.x, pl.pos.y, pl.pos.z - 6)
    bot.mesh.position.copy(bot.pos)
    pl.pitch = 0; pl.yaw = 0; pl.fireCooldown = 0
    const hpB2 = bot.hp
    pl.tryFire()
    await new Promise(r => setTimeout(r, 250))
    log.push(['6m: hp', hpB2, '→', bot.hp, 'shotsHit', pl.stats.shotsHit])

    return log
  })
  for (const row of out) console.log(row.join(' | '))

  // отдельный тест бочки
  const bOut = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const log = []
    pl.reloadTimer = 0; pl.fireCooldown = 0
    const b = g.barrels.barrels.find(b => !b.destroyed)
    pl.pos.set(b.x - 12, b.y + 1, b.z); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0)
    pl.yaw = -Math.PI / 2; pl.pitch = 0
    log.push(['barrel', b.x.toFixed(1), b.y.toFixed(1), b.z.toFixed(1), 'hp', b.hp])
    log.push(['pl', pl.pos.x.toFixed(1), pl.pos.y.toFixed(1), pl.pos.z.toFixed(1)])
    const eye = pl.eyePos()
    log.push(['eyeY', eye.y.toFixed(2), 'barrelTop', (b.y + 1.15).toFixed(2)])
    let fired = 0
    for (let i = 0; i < 4; i++) {
      pl.pitch = 0; pl.fireCooldown = 0
      if (pl.tryFire()) fired++
    }
    log.push(['fired', fired])
    await new Promise(r => setTimeout(r, 1000))
    log.push(['barrelHp', b.hp, 'destroyed', b.destroyed])
    return log
  })
  for (const row of bOut) console.log(row.join(' | '))

  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
