// Диагностика пули v2: куда реально летит трассер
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

  const out = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const log = []
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    // ждём бота на земле
    let bot = null
    for (let i = 0; i < 100 && !bot; i++) {
      bot = g.bots.bots.find(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!bot) await new Promise(r => setTimeout(r, 500))
    }
    if (!bot) return ['нет бота']
    // шпион трассера
    window.__tracers = []
    const origTracer = g.effects.spawnTracer.bind(g.effects)
    g.effects.spawnTracer = (a, b) => {
      window.__tracers.push([b.x.toFixed(1), b.y.toFixed(1), b.z.toFixed(1)])
      origTracer(a, b)
    }
    // даём АКМ в руки напрямую
    pl.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    pl.inv.activeSlot = 0
    pl.inv.ammo['762'] = 120
    // позиция на ВПП (север), бот в 50 м
    pl.pos.set(655, 12.1, -40); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    bot.pos.set(655, 12, -90)
    bot.mesh.position.copy(bot.pos)
    log.push(['bot', bot.name, bot.state, 'hp', bot.hp])
    // кадр паузы (как «настоящий» выстрел после оседания)
    await new Promise(r => setTimeout(r, 120))
    pl.pitch = 0; pl.yaw = 0; pl.fireCooldown = 0
    pl.reloadTimer = 0; pl.switchTimer = 0; pl.healTimer = 0
    const eye = pl.eyePos()
    log.push(['eye', eye.x.toFixed(2), eye.y.toFixed(2), eye.z.toFixed(2), 'crou', pl.crouched, 'prone', pl.prone])
    log.push(['botPos', bot.pos.x.toFixed(1), bot.pos.y.toFixed(1), bot.pos.z.toFixed(1)])
    const fired = pl.tryFire()
    log.push(['fired', fired, 'hitMarkerT', g.hitMarkerT.toFixed(2), 'shotsHit', pl.stats.shotsHit])
    await new Promise(r => setTimeout(r, 250))
    log.push(['after: hitMarkerT', g.hitMarkerT.toFixed(2), 'shotsHit', pl.stats.shotsHit, 'botHp', bot.hp.toFixed(1)])
    log.push(['tracers', JSON.stringify(window.__tracers)])
    return log
  })
  for (const r of out) console.log(r.join(' | '))
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
