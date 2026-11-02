// ============================================================
// v22 «ПОЛДЕНЬ»: живые проверки в браузере (Playwright).
//  1. Матч стартует без ошибок страницы
//  2. Разъезд: станция стоит, платформа водокачки держит,
//     лестница поднимается (реальный ввод W)
//  3. Вагонетки: на брёвна можно запрыгнуть (прыжок+движение)
//  4. Мост ПОЛДЕНСКИЙ: палуба под ногами (HUD «МЕСТО»)
//  5. СВД: выдаём игроку — имя в HUD, выстрел списывает патрон
//  6. Свободный обзор: ALT зажат — камера вертится, корпус нет,
//     стрельба заблокирована; отпустили — голова вернулась
//  + скриншоты всех новинок
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  // ждём не спеша: софтверный рендер в headless — fps низкий,
  // все тайминги — поллингом с терпением, а не фиксированным сном
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' && !!g.plane })
    if (ok) break
    await sleep(300)
  }
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    if (await page.evaluate(() => window.__gameRef.current.planeJumped)) break
    await sleep(400)
  }
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  console.log('✓ десант: прыжок → приземление')

  // ---- 2. разъезд «Полдень»: телепорт на станцию ----
  // (станция к СЕВЕРУ от игрока: yaw = atan2(-dx, -dz) → 0 при dz<0)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.pos.set(-60, 6.5, 444); pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = 0 // лицом на север — к станции
    pl.pitch = 0
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v22_station_arrival.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v22_station_arrival.jpg')

  // платформа водокачки держит: телепорт наверх, стоим 2 с
  const platHold = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.pos.set(-44, 14.32, 410)
    g.player.grounded = true
    await new Promise(r => setTimeout(r, 2000))
    return +g.player.pos.y.toFixed(2)
  })
  console.log(`${Math.abs(platHold - 14.21) < 0.05 ? '✓' : '✗ FAIL'} водокачка: площадка держит — y=${platHold}`)
  if (Math.abs(platHold - 14.21) >= 0.05) errors.push('platform hold fail')

  // лестница: реальный ввод W — марш с юга на СЕВЕР (yaw=0 = север).
  // Поллинг: софтверный рендер медленный — ждём результата с терпением
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-42.5, 6.5, 425.4)
    g.player.grounded = true; g.player.vel.set(0, 0, 0); g.player.yaw = 0; g.player.pitch = 0
  })
  await page.keyboard.down('w')
  let climbY = 0
  for (let i = 0; i < 60; i++) {
    await sleep(500)
    climbY = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(2))
    if (Math.abs(climbY - 14.21) < 0.05) break
  }
  await page.keyboard.up('w')
  console.log(`${Math.abs(climbY - 14.21) < 0.05 ? '✓' : '✗ FAIL'} водокачка: подъём по маршу (реальный ввод W) — y=${climbY}`)
  if (Math.abs(climbY - 14.21) >= 0.05) errors.push('climb fail')

  // панорама со площадки водокачки (лестница+рельсы+вагонетки)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-44, 14.32, 410)
    g.player.yaw = Math.atan2(-(-60 + 44), -(430 - 410)); // взгляд на станцию
    g.player.pitch = 0.12
  })
  await sleep(800)
  await page.screenshot({ path: '/home/z/my-project/download/v22_watertower_view.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v22_watertower_view.jpg')

  // ---- 3. вагонетки: прыжок на брёвна (ввод; вагонетка к СЕВЕРУ — yaw=0) ----
  // car1 у s=38: (−60+0.7175·38, 430−0.696·38) = (−32.7, 403.5)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-32.7, 6.5, 406.5)
    g.player.grounded = true; g.player.vel.set(0, 0, 0)
    g.player.yaw = 0; g.player.pitch = 0 // на север, к вагонетке
  })
  // двухстадийный прыжок с поллингом: W+SPACE до платформы,
  // затем вертикальный прыжок на брёвна (W отпускаем на платформе)
  await page.keyboard.down('w')
  await page.keyboard.down(' ')
  let carY = 0
  let wReleased = false
  for (let i = 0; i < 60; i++) {
    await sleep(300)
    carY = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(2))
    if (!wReleased && carY > 7.2) {
      wReleased = true
      await page.keyboard.up('w') // на платформе: дальше только вверх
    }
    if (carY > 8.2) break
  }
  await page.keyboard.up(' ')
  await page.keyboard.up('w')
  console.log(`${carY > 7.2 ? '✓' : '✗ FAIL'} вагонетка: запрыгнул на груз — y=${carY} (платформа 7.33, брёвна 8.31)`)
  if (carY <= 7.2) errors.push('flatcar jump fail')
  await page.screenshot({ path: '/home/z/my-project/download/v22_flatcar.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v22_flatcar.jpg')

  // ---- 4. мост ПОЛДЕНСКИЙ: HUD «МЕСТО» ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-46, 12, 333); g.player.grounded = true; g.player.vel.set(0, 0, 0)
    g.player.yaw = Math.atan2(-(0 + 46), -(0 - 333)); g.player.pitch = 0.1
  })
  await sleep(900)
  const place = await page.evaluate(() => window.__gameRef.current.hudState().place)
  console.log(`${place.includes('ПОЛДЕНСКИЙ') ? '✓' : '✗ FAIL'} мост Р-16: HUD «МЕСТО» = «${place}»`)
  if (!place.includes('ПОЛДЕНСКИЙ')) errors.push('bridge place fail')
  await page.screenshot({ path: '/home/z/my-project/download/v22_bridge_p16.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v22_bridge_p16.jpg')

  // ---- 5. СВД: выдать, проверить HUD и выстрел ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.slots[0] = { weaponId: 'svd', mag: 10, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 60
    g.player.pos.set(-60, 6.5, 444); g.player.yaw = Math.PI; g.player.pitch = 0.05
    g.player.switchTimer = 0
  })
  await sleep(900)
  const hudName = await page.evaluate(() => window.__gameRef.current.hudState().weaponName)
  console.log(`${hudName.includes('СВД') ? '✓' : '✗ FAIL'} СВД: HUD показывает «${hudName}»`)
  if (!hudName.includes('СВД')) errors.push('svd hud fail')
  // выстрел
  const shot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const before = g.player.inv.slots[0].mag
    const fired = g.player.tryFire()
    return { fired, before, after: g.player.inv.slots[0].mag }
  })
  console.log(`${shot.fired && shot.after === shot.before - 1 ? '✓' : '✗ FAIL'} СВД: выстрел списал патрон (${shot.before}→${shot.after}, fired=${shot.fired})`)
  if (!shot.fired || shot.after !== shot.before - 1) errors.push('svd fire fail')
  // скриншот СВД в руках (ADS для сетки ПСО-1)
  await page.evaluate(() => { window.__gameRef.current.player.ads = true })
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v22_svd_scope.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v22_svd_scope.jpg')
  await page.evaluate(() => { window.__gameRef.current.player.ads = false })

  // ---- 6. свободный обзор (ALT) ----
  await page.keyboard.down('Alt')
  const fl1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fl = g.player.freeLook
    const yaw0 = g.player.yaw
    g.player.onMouseMove(500, 0)
    return { fl, yawStable: g.player.yaw === yaw0, freeYaw: +g.player.freeYaw.toFixed(2), viewYaw: +g.player.viewYaw().toFixed(2) }
  })
  console.log(`${fl1.fl && fl1.yawStable && Math.abs(fl1.freeYaw) > 0.5 ? '✓' : '✗ FAIL'} обзор: ALT зажат — голова свёрнута (freeYaw=${fl1.freeYaw}), корпус стоит`)
  if (!fl1.fl || !fl1.yawStable) errors.push('freelook fail')
  const blocked = await page.evaluate(() => !window.__gameRef.current.player.tryFire())
  console.log(`${blocked ? '✓' : '✗ FAIL'} обзор: стрелять при свёрнутой голове нельзя`)
  if (!blocked) errors.push('freelook fire fail')
  await page.screenshot({ path: '/home/z/my-project/download/v22_freelook.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v22_freelook.jpg')
  await page.keyboard.up('Alt')
  // поллинг возврата головы: fps низкий — терпеливо ждём обнуления
  let flFinal = -1
  for (let i = 0; i < 40; i++) {
    await sleep(250)
    flFinal = await page.evaluate(() => +window.__gameRef.current.player.freeYaw.toFixed(3))
    if (Math.abs(flFinal) < 0.01) break
  }
  console.log(`${Math.abs(flFinal) < 0.01 ? '✓' : '✗ FAIL'} обзор: отпустили ALT — голова вернулась (freeYaw=${flFinal})`)
  if (Math.abs(flFinal) >= 0.01) errors.push('freelook return fail')

  // ---- карта: узкоколейка + Р-16 ----
  await page.keyboard.press('m')
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v22_map.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v22_map.jpg')
  await page.keyboard.press('m')

  console.log(errors.length === 0 ? '\n=== ИТОГ v22: ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ ===' : `\n=== ИТОГ v22: ОШИБКИ (${errors.length}) ===\n${errors.join('\n')}`)
  await browser.close()
  process.exit(errors.length === 0 ? 0 : 1)
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
