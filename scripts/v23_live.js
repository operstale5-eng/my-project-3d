// ============================================================
// v23 «ГОРН»: живые проверки РПГ-7 в браузере (Playwright).
//  1. Выдача: HUD имя, резерв ракет
//  2. Выстрел в стену: ракета летит → взрыв (тряска, снаряд удалён)
//  3. Выстрел в бота с 30 м: минус один кэмпер (убийство честное)
//  4. Скриншоты: viewmodel, ракета в полёте со следом, взрыв
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' && !!g.plane })
    if (ok) break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  console.log('✓ десант: приземление')

  // ---- выдача РПГ ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.inv.slots[0] = { weaponId: 'rpg7', mag: 1, att: [] }
    pl.inv.activeSlot = 0
    pl.inv.ammo['rocket'] = 5
    pl.switchTimer = 0
    // полигон: плоское место у Центрального (город плато 22 м),
    // стреляем ВНИЗ в ровную землю — быстрое попадание
    pl.pos.set(0, 22.0, 60); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
    pl.yaw = 0; pl.pitch = -0.3 // заметно вниз — детонация в ~30 м
    pl.hp = 100
  })
  await sleep(900)
  const hud = await page.evaluate(() => {
    const h = window.__gameRef.current.hudState()
    return { name: h.weaponName, reserve: h.ammoReserve, mag: h.ammoMag }
  })
  console.log(`${hud.name.includes('РПГ-7') ? '✓' : '✗ FAIL'} HUD: «${hud.name}», магазин ${hud.mag}/${hud.reserve}`)
  if (!hud.name.includes('РПГ-7')) errors.push('rpg hud fail')
  await page.screenshot({ path: '/home/z/my-project/download/v23_rpg_view.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v23_rpg_view.jpg')

  // ---- выстрел в землю (ракета улетает, взрыв вдалеке) ----
  const launch1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fired = g.player.tryFire()
    return { fired, rockets: g.rockets.length, shake0: g.shakeCount }
  })
  console.log(`${launch1.fired && launch1.rockets === 1 ? '✓' : '✗ FAIL'} запуск: ракета в полёте (снарядов=${launch1.rockets})`)
  if (!launch1.fired || launch1.rockets !== 1) errors.push('rocket launch fail')
  // скриншот ракеты со следом (успеть, пока летит)
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v23_rocket_flight.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v23_rocket_flight.jpg')
  // ждём детонации (поллинг — софтверный рендер медленный, до 45 с)
  let boom = null
  for (let i = 0; i < 90; i++) {
    await sleep(500)
    boom = await page.evaluate(() => ({
      rockets: window.__gameRef.current.rockets.length,
      shake: window.__gameRef.current.shakeCount,
    }))
    if (boom.rockets === 0) break
  }
  console.log(`${boom.rockets === 0 ? '✓' : '✗ FAIL'} детонация: снаряд сработал (в полёте=${boom.rockets}, трясок=${boom.shake})`)
  if (boom.rockets !== 0) errors.push('rocket detonate fail')
  // перезарядка
  const reloaded = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.tryReload()
    await new Promise(r => setTimeout(r, 300))
    return { reloading: g.player.reloadTimer > 0, reserve: g.player.inv.ammo['rocket'] }
  })
  console.log(`${reloaded.reloading ? '✓' : '✗ FAIL'} перезарядка пошла (резерв ${reloaded.reserve} ракет)`)

  // ---- выстрел в бота с ~25 м (форсим бота на землю рядом) ----
  // полигон: коридор узкоколейки у разъезда — плоско (6.5 м), БЕЗ
  // зданий (фильтр v22 не даёт им спавниться в полотне) — ракете
  // ничего не мешает долететь до цели
  const botShot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bot = g.bots.bots.find(b => b.alive)
    if (!bot) return { ok: false, why: 'нет бота' }
    // бота — на рельсы в 25 м к северу от игрока (лут-режим: стоит)
    const px = -60, pz = 445
    bot.state = 'loot'; bot.stateTimer = 120
    bot.pos.set(px, 6.5, pz - 25)
    bot.hp = 100
    g.player.pos.set(px, 6.5, pz)
    g.player.grounded = true
    // прицел точно в бота
    const dx = bot.pos.x - g.player.pos.x
    const dz = bot.pos.z - g.player.pos.z
    const dy = (bot.pos.y + 1.0) - (g.player.pos.y + 1.62)
    const lenH = Math.hypot(dx, dz)
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = Math.atan2(dy, lenH)
    g.player.reloadTimer = 0
    g.player.fireCooldown = 0 // после первого выстрела кулдаун 2.2 с — сброс
    if (g.player.inv.slots[0].mag < 1) { g.player.inv.slots[0].mag = 1 }
    const fired = g.player.tryFire()
    return { ok: true, fired, botName: bot.name, botId: bot.id }
  })
  if (!botShot.ok) {
    console.log('✗ нет живого бота для теста')
    errors.push('no bot')
  } else {
    console.log(`   выстрел по боту: fired=${botShot.fired}`)
    if (!botShot.fired) errors.push('bot shot not fired')
    // ждём попадания/смерти (поллинг до 45 с — софтверный рендер)
    let botDead = false
    let botHp = 100
    for (let i = 0; i < 90; i++) {
      await sleep(500)
      const st = await page.evaluate((id) => {
        const b = window.__gameRef.current.bots.bots.find(x => x.id === id)
        return { alive: b.alive, hp: Math.round(b.hp) }
      }, botShot.botId)
      botDead = !st.alive
      botHp = st.hp
      if (botDead) break
    }
    console.log(`${botDead ? '✓' : '✗ FAIL'} РПГ по боту «${botShot.botName}»: 100 hp → ${botDead ? 'мёртв' : botHp + ' hp'}`)
    if (!botDead) errors.push('rpg bot kill fail')
    await page.screenshot({ path: '/home/z/my-project/download/v23_rpg_boom.jpg', type: 'jpeg', quality: 86 })
    console.log('снимок: v23_rpg_boom.jpg')
  }

  console.log(errors.length === 0 ? '\n=== ИТОГ v23: ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ ===' : `\n=== ИТОГ v23: ОШИБКИ (${errors.length}) ===\n${errors.join('\n')}`)
  await browser.close()
  process.exit(errors.length === 0 ? 0 : 1)
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
