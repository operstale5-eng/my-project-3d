// ============================================================
// v24 «ГЛУБИНА»: живые проверки в браузере (Playwright).
// Физика (заезд по серпантину, мостки) проверена юнит-тестами —
// софтверный рендер headless идёт в ~30х замедлении, длинные
// заезды нереальны. Здесь: визуал + HUD + связка систем.
//  1. Мир собирается без ошибок, десант
//  2. Панорама карьера с бермы (террасы, озеро, серпантин, баржа)
//  3. Самосвал «БЕГЕМОТ»: посадка через F, HUD, виды с серпантина
//  4. Баржа-земснаряд и мостки (с палубы и с берега)
//  5. АС «ВАЛ»: HUD + глушёный выстрел
//  6. Карта: кольца карьера + грунтовка
//  7. ФПС + ошибки страницы
// Скриншоты — download/v24_*.jpg. Запуск: bun scripts/v24_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const results = []
const errors = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
    if (ok) break
    await sleep(400)
  }
  check('матч стартовал (фаза самолёта)', await page.evaluate(() => window.__gameRef.current.phase) === 'plane')
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  // неуязвимость на время теста
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
  })

  // ---------- 2. ПАНОРАМА КАРАЬЕРА с бермы ----------
  // (forward игрока = (−sin yaw, −cos yaw): yaw = atan2(−dx, −dz))
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-430, 13.5, 30); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -455 - (-430), dz = -75 - 30 // на центр котлована
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.24
  })
  await sleep(1800)
  await page.screenshot({ path: '/home/z/my-project/download/v24_quarry_rim.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_quarry_rim.jpg')
  // вторая точка: с северо-восточной бермы (бытовки + ангар)
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-360, 13.5, -128); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -455 - (-360), dz = -75 - (-128)
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.22
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/quarry_ne.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: quarry_ne.jpg (сектор бытовок)')

  // ---------- 3. САМОСВАЛ «БЕГЕМОТ» ----------
  const truckInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && !v.destroyed)
    return v ? { x: v.pos.x, y: v.pos.y, z: v.pos.z, hp: v.hp } : null
  })
  check('самосвал «БЕГЕМОТ» заспавнен (у серпантина)', !!truckInfo && truckInfo.hp === 200,
    truckInfo ? `y=${truckInfo.y.toFixed(1)}` : '—')
  const truckCount = await page.evaluate(() =>
    window.__gameRef.current.vehicles.vehicles.filter(v => v.kind === 'truck').length)
  check('самосвалов на карте: 2 (карьер + съезд с Р-7)', truckCount === 2, `n=${truckCount}`)

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && !v.destroyed)
    const pl = g.player
    pl.pos.set(v.pos.x + 2.2, v.pos.y, v.pos.z + 1.2); pl.vel.set(0, 0, 0)
    // взгляд НА самосвал (с юго-востока)
    pl.yaw = Math.atan2(2.2, 1.2) + Math.PI
    pl.pitch = -0.1
  })
  await sleep(700)
  // вид на самосвал снаружи перед посадкой
  await page.screenshot({ path: '/home/z/my-project/download/v24_truck.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_truck.jpg (самосвал у серпантина)')
  await page.keyboard.press('KeyF')
  await sleep(700)
  const driving = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { driving: g.player.driving, name: g.hudState().vehicleName, speed: g.hudState().speedKmh }
  })
  check('посадка за руль (F), HUD «САМОСВАЛ „БЕГЕМОТ“»', driving.driving && driving.name.includes('БЕГЕМОТ'),
    `${driving.name}`)
  await page.evaluate(() => {
    // в кабине — взгляд по ходу машины ( fwd машины = (sin,cos),
    // игрок — обратная конвенция: +π)
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && v.occupied)
    g.player.yaw = v.yaw + Math.PI
    g.player.pitch = -0.1
  })
  await sleep(500)
  await page.screenshot({ path: '/home/z/my-project/download/v24_truck_cab.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_truck_cab.jpg (из кабины)')

  // телемарш по серпантину: машина+водитель на середину дороги и к озеру
  // (физика спуска доказана юнит-тестом; здесь — визуальная связка)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && v.occupied)
    // середина серпантина: phi=1.3, r=99.5 — взгляд на центр озера
    const phi = 1.3, r = 108 + (68 - 108) * (1.3 / 2.8)
    const px = -455 + Math.cos(phi) * r, pz = -75 + Math.sin(phi) * r
    v.pos.set(px, 8.9, pz)
    v.yaw = phi + Math.PI / 2 // по касательной вниз
    g.player.pos.set(px, v.pos.y + 2.05, pz)
    const dx = -455 - px, dz = -75 - pz
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.16
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v24_truck_serpantin.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_truck_serpantin.jpg (на серпантине)')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && v.occupied)
    const px = -455 + 68 * Math.cos(2.8), pz = -75 + 68 * Math.sin(2.8)
    v.pos.set(px, 3.4, pz)
    v.yaw = 2.8 + Math.PI / 2
    g.player.pos.set(px, v.pos.y + 2.05, pz)
    const dx = -455 - px, dz = -75 - pz
    g.player.yaw = Math.atan2(-dx, -dz)
    g.player.pitch = -0.12
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v24_truck_lakeside.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_truck_lakeside.jpg (у берега озера)')
  await page.keyboard.press('KeyF')
  await sleep(600)

  // ---------- 4. БАРЖА-ЗЕМСНАРЯД И МОСТКИ ----------
  // с берега уступа 2 на мостки и баржу: d=(0,+35) → yaw = atan2(0,-35)=π
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-451, 3.4, -143); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = -0.08
  })
  await sleep(1400)
  await page.screenshot({ path: '/home/z/my-project/download/v24_pier.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_pier.jpg (мостки к земснаряду)')
  // на палубе баржи, взгляд на рубку (в −Z: рубка на z=-112)
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-451, 0.45, -104); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = 0.05
  })
  await sleep(1400)
  const deckY = await page.evaluate(() => window.__gameRef.current.player.pos.y)
  check('палуба баржи держит игрока (y≈0.45)', Math.abs(deckY - 0.45) < 0.2, `y=${deckY.toFixed(2)}`)
  await page.screenshot({ path: '/home/z/my-project/download/v24_barge.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_barge.jpg (палуба земснаряда)')
  // военный лут на палубе?
  const bargeLoot = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.loot.entities.filter(l => Math.hypot(l.pos.x + 451, l.pos.z + 108) < 8).length
  })
  check('военный лут на палубе земснаряда', bargeLoot >= 2, `предметов=${bargeLoot}`)

  // ---------- 5. АС «ВАЛ» ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.inv.slots[0] = { weaponId: 'val', mag: 20, att: [] }
    pl.inv.activeSlot = 0
    pl.inv.ammo['939'] = 60
    pl.switchTimer = 0
    pl.pos.set(-428, 8.2, -2); pl.grounded = true; pl.vel.set(0, 0, 0)
    // взгляд на экскаватор (-428.2, 5.7): d=(−0.2, 7.7) → yaw = atan2(0.2, −7.7)
    pl.yaw = Math.atan2(0.2, -7.7)
    pl.pitch = -0.08
    pl.hp = 100
  })
  await sleep(1400)
  const valHud = await page.evaluate(() => {
    const h = window.__gameRef.current.hudState()
    return { name: h.weaponName, mag: h.ammoMag, reserve: h.ammoReserve }
  })
  check('АС «ВАЛ»: HUD + магазин 20/60', valHud.name.includes('ВАЛ') && valHud.mag === 20 && valHud.reserve === 60,
    `${valHud.name} ${valHud.mag}/${valHud.reserve}`)
  await page.screenshot({ path: '/home/z/my-project/download/v24_val.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_val.jpg (viewmodel АС «ВАЛ»)')

  const shot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fired = g.player.tryFire()
    return { fired, mag: g.player.inv.slots[0].mag }
  })
  check('ВАЛ: выстрел ушёл, магазин 19', shot.fired && shot.mag === 19, `mag=${shot.mag}`)
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v24_val_fire.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_val_fire.jpg')

  // ---------- 6. КАРТА ----------
  await page.keyboard.press('KeyM')
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v24_map.jpg', type: 'jpeg', quality: 88 })
  await page.keyboard.press('KeyM')
  console.log('снимок: v24_map.jpg (кольца карьера + грунтовка)')

  // ---------- 7. ФПС + ошибки ----------
  await sleep(4000)
  const fps = await page.evaluate(() => window.__gameRef.current.hudState().fps)
  check('ФПС в игре (софтверный рендер)', fps > 4, `${fps} fps`)
  check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | ') || '—')

  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(fails === 0 ? '\nВСЕ ЖИВЫЕ ТЕСТЫ v24 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${fails}`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
