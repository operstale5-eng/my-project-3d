// ============================================================
// v36 «КАРАУЛ»: живые проверки станкового НСВ-12,7 «УТЁС».
//  1. Мир собран: 6 пулемётов (4 вышки ИТК-9 + 2 гнезда «ЩИТА»),
//     ленты полные, визуал head/inner привязан
//  2. ВИД СНАРУЖИ: вышка с тумбой и стволом над парапетом
//  3. ПОСАДКА: телепорт на платформу СЗ-вышки → F → manning,
//     HUD-панель «УТЁС»; ДВИЖЕНИЕ ЗАБЛОКИРОВАНО (W не ведёт)
//  4. НАВОДКА: ствол повторяет взгляд (head.rotation.y = yaw,
//     inner.rotation.x = pitch), вертикаль клемпится
//  5. ОЧЕРЕДЬ: player.firing 1.2 с → лента тратится, heat растёт,
//     трассеры/вспышки, СЛУХ: боты в радиусе 900 м идут проверять
//  6. ПЕРЕГРЕВ: 38 подряд → locked, HUD «ПЕРЕГРЕВ — ВЕНТИЛЯЦИЯ»,
//     пар из-под ствола; через ~2 с отпускает
//  7. ЛЕНТА: допиваем до 0 → «СМЕНА ЛЕНТЫ» 6 с → снова 50
//  8. ВЫХОД: F → пешком, W снова двигает
//  9. ГНЕЗДО БАЗЫ: тренога за мешками (посадка/скриншот)
// 10. Миникарта: ромбики «УТЁСОВ» + 0 ошибок страницы
// Запуск: node scripts/v36_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

// СЗ-вышка ИТК-9: (-60-28, 620-22), пол платформы 9+7.7+0.16
const TW = { x: -88, z: 598, y: 16.86 }

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает на 3000')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // ---------- 1. парк пулемётов ----------
  const fleet = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.turrets.map(t => ({
      x: +t.x.toFixed(1), z: +t.z.toFixed(1), y: +t.floorY.toFixed(2),
      belt: t.belt, heat: t.heat, tower: t.onTower,
      vis: !!(t.head && t.inner && t.head.children.length > 0),
    }))
  })
  check('парк: 6 «УТЁСОВ»', fleet.length === 6, `n=${fleet.length}`)
  check('парк: 4 на вышках + 2 гнезда', fleet.filter(f => f.tower).length === 4 && fleet.filter(f => !f.tower).length === 2)
  check('парк: визуал привязан (head/inner с мешами)', fleet.every(f => f.vis))
  check('парк: ленты полные, стволы холодные', fleet.every(f => f.belt === 50 && f.heat === 0))
  const twr = fleet.find(f => Math.abs(f.x - TW.x) < 1 && Math.abs(f.z - TW.z) < 1)
  check('вышка СЗ: точка совпадает с TURRET_SPOTS', !!twr && Math.abs(twr.y - TW.y) < 0.05, JSON.stringify(twr))

  // ---------- 2. вид на вышку снаружи (двор) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // двор, к югу от плаца — СЗ-вышка на северо-западе: смотрим на неё
    pl.pos.set(-70, 9.1, 610); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -88 - pl.pos.x, dz = 598 - pl.pos.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = 0.42
    g.update()
  })
  await sleep(700)
  await snap(page, 'v36_tower_outside.jpg', 'двор ИТК-9: вышка с «УТЁСОМ» на тумбе, ствол над парапетом')

  // ---------- 3. посадка за пулемёт ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // прямо у тумбы на платформе (СЗ-вышка: -88, 598, пол 16.86)
    pl.pos.set(-88 + 1.1, 16.86 + 0.02, 598 + 0.3)
    pl.vel.set(0, 0, 0); pl.grounded = true
    pl.pitch = 0
    g.update()
  })
  const mount1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const label = g.interactLabel()
    g.interact()
    g.update()
    return { label, manning: g.player.manning, turret: !!g.mannedTurret }
  })
  check('посадка: подсказка «ЗАСТУПИТЬ ЗА «УТЁС»»', String(mount1.label).includes('УТЁС'), mount1.label)
  check('посадка: за пулемётом (manning, mannedTurret)', mount1.manning && mount1.turret)
  const hud1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.hudState()
  })
  check('HUD: панель «УТЁСА» (turret=true, лента 50)', hud1.turret === true && hud1.turretBelt === 50 && hud1.turretHeat === 0)

  // движение заблокировано: W 1.5 с — позиция та же
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  const posBefore = await page.evaluate(() => { const p = window.__gameRef.current.player.pos; return [p.x, p.z] })
  await page.keyboard.down('KeyW')
  await sleep(1500)
  await page.keyboard.up('KeyW')
  const posAfter = await page.evaluate(() => { const p = window.__gameRef.current.player.pos; return [p.x, p.z] })
  const drift = Math.hypot(posAfter[0] - posBefore[0], posAfter[1] - posBefore[1])
  check('движение ЗАБЛОКИРОВАНО за пулемётом (W: дрейф < 0.2 м)', drift < 0.2, `дрейф ${drift.toFixed(2)} м`)

  // ---------- 4. наводка: ствол повторяет взгляд ----------
  const aim = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const t = g.mannedTurret
    pl.yaw = 1.23; pl.pitch = -0.4
    g.update()
    const dYaw = Math.abs(t.head.rotation.y - pl.yaw)
    const dPitch = Math.abs(t.inner.rotation.x - pl.pitch)
    // клемп вертикали: -1.15..0.35
    pl.pitch = -2.0
    g.update()
    const clampedLow = pl.pitch
    pl.pitch = 1.0
    g.update()
    const clampedHigh = pl.pitch
    pl.pitch = -0.1
    return { dYaw, dPitch, clampedLow, clampedHigh }
  })
  check('наводка: ствол повторяет взгляд (Δyaw < 0.02)', aim.dYaw < 0.02, `Δ=${aim.dYaw.toFixed(3)}`)
  check('наводка: вертикаль ствола =.pitch (Δ < 0.02)', aim.dPitch < 0.02, `Δ=${aim.dPitch.toFixed(3)}`)
  check('наводка: вертикаль клемпится (-1.15 / +0.35)', Math.abs(aim.clampedLow + 1.15) < 0.01 && Math.abs(aim.clampedHigh - 0.35) < 0.01,
    `low=${aim.clampedLow.toFixed(2)} high=${aim.clampedHigh.toFixed(2)}`)

  // ---------- 5. очередь ----------
  // шпион слуха: turretFire обязан звать alertFromShot с радиусом 900
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__turretHear = { calls: 0, radius: 0 }
    const orig = g.bots.alertFromShot.bind(g.bots)
    g.bots.alertFromShot = (pos, r) => { window.__turretHear.calls++; window.__turretHear.radius = r; orig(pos, r) }
  })
  await page.evaluate(() => { window.__gameRef.current.player.firing = true })
  await sleep(1200)
  await snap(page, 'v36_tower_fire.jpg', 'очередь 12,7 мм: трассеры от вышки через двор')
  const burst = await page.evaluate(() => {
    const g = window.__gameRef.current
    const h = g.hudState()
    return { shots: g.turretShots, belt: h.turretBelt, heat: +h.turretHeat.toFixed(3), locked: h.turretLocked, firing: g.player.firing, hear: window.__turretHear }
  })
  check('очередь: стреляет (turretShots > 0)', burst.shots > 0, `выстрелов ${burst.shots}`)
  check('очередь: лента тратится (belt < 50)', burst.belt < 50, `лента ${burst.belt}`)
  check('очередь: ствол греется (heat > 0.2)', burst.heat > 0.2, `нагрев ${burst.heat}`)
  check('слух 900 м: alertFromShot при каждом выстреле', burst.hear.calls >= burst.shots && burst.hear.radius === 900, `вызовов ${burst.hear.calls} × r=${burst.hear.radius}`)
  await page.evaluate(() => { window.__gameRef.current.player.firing = false })
  await sleep(400)

  // ---------- 6. перегрев ----------
  // добиваем до locked (38 выстрелов суммарно) — очередь с паузами
  let lockedInfo = null
  for (let i = 0; i < 40 && !lockedInfo; i++) {
    await page.evaluate(() => { window.__gameRef.current.player.firing = true })
    await sleep(600)
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { locked: g.mannedTurret?.locked ?? false, heat: g.mannedTurret?.heat ?? 0, belt: g.mannedTurret?.belt ?? 0 }
    })
    if (st.locked) lockedInfo = st
  }
  await page.evaluate(() => { window.__gameRef.current.player.firing = false })
  check('перегрев: 38 подряд → ствол заклинило (locked)', !!lockedInfo, lockedInfo ? `heat=${lockedInfo.heat.toFixed(2)} belt=${lockedInfo.belt}` : 'не поймали')
  await sleep(300)
  const lockHud = await page.evaluate(() => document.body.innerText.includes('ПЕРЕГРЕВ'))
  check('HUD: «ПЕРЕГРЕВ — ВЕНТИЛЯЦИЯ» виден', lockHud === true)
  // очередь в lock не стреляет
  const shotsBefore = await page.evaluate(() => window.__gameRef.current.turretShots)
  await page.evaluate(() => { window.__gameRef.current.player.firing = true })
  await sleep(700)
  const shotsInLock = await page.evaluate(() => window.__gameRef.current.turretShots)
  await page.evaluate(() => { window.__gameRef.current.player.firing = false })
  check('перегрев: огонь заблокирован (выстрелов 0 за 0.7 с)', shotsInLock === shotsBefore, `${shotsBefore} → ${shotsInLock}`)
  await snap(page, 'v36_overheat.jpg', 'HUD: красная шкала «ПЕРЕГРЕВ — ВЕНТИЛЯЦИЯ», пар из-под ствола')
  // вентиляция ~1.83 с → ждём 2.6 с
  await sleep(2600)
  const vented = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { locked: g.mannedTurret.locked, heat: +g.mannedTurret.heat.toFixed(2) }
  })
  check('вентиляция: ~1.8 с — стрелять снова можно', vented.locked === false, `heat=${vented.heat}`)

  // ---------- 7. лента до нуля + смена ----------
  let belt0 = false
  for (let i = 0; i < 60 && !belt0; i++) {
    await page.evaluate(() => { window.__gameRef.current.player.firing = true })
    await sleep(500)
    belt0 = await page.evaluate(() => {
      const t = window.__gameRef.current.mannedTurret
      return t.belt === 0 && t.reloadT > 0
    })
  }
  await page.evaluate(() => { window.__gameRef.current.player.firing = false })
  check('лента: 50/50 израсходована → смена началась', belt0)
  const reloadHud = await page.evaluate(() => document.body.innerText.includes('СМЕНА ЛЕНТЫ'))
  check('HUD: «СМЕНА ЛЕНТЫ» при reloadT > 0', reloadHud === true)
  await sleep(6700)
  const beltAfter = await page.evaluate(() => window.__gameRef.current.mannedTurret.belt)
  check('лента: через 6 с — новая (50)', beltAfter === 50, `лента ${beltAfter}`)
  await snap(page, 'v36_tower_hud.jpg', 'за пулемётом: панель ленты/нагрева, прицел поверх ствола')

  // ---------- 8. выход ----------
  await page.keyboard.press('KeyF')
  await sleep(300)
  const ex = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { manning: g.player.manning, hud: g.hudState().turret }
  })
  check('выход: F — сойти (manning=false, панель скрыта)', ex.manning === false && ex.hud === false)
  const posBefore2 = await page.evaluate(() => { const p = window.__gameRef.current.player.pos; return [p.x, p.z] })
  await page.keyboard.down('KeyW')
  await sleep(1000)
  await page.keyboard.up('KeyW')
  const posAfter2 = await page.evaluate(() => { const p = window.__gameRef.current.player.pos; return [p.x, p.z] })
  const moved = Math.hypot(posAfter2[0] - posBefore2[0], posAfter2[1] - posBefore2[1])
  check('выход: снова ходим (W > 1 м за 1 с)', moved > 1, `${moved.toFixed(1)} м`)
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })

  // ---------- 9. гнездо базы «ЩИТ» ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // гнездо A (30, -159.4, рельеф 26): подходим с юга (внутрь базы),
    // вплотную к треноге (в mountR 1.75)
    pl.pos.set(30, 26.1, -158.4); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.atan2(0.83, 0.55); pl.pitch = 0
    g.update()
  })
  const mount2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const label = g.interactLabel()
    g.interact()
    g.update()
    return { label, manning: g.player.manning, tower: g.mannedTurret?.onTower, y: +g.player.pos.y.toFixed(1) }
  })
  check('гнездо: подсказка «ЗАСТУПИТЬ»', String(mount2.label).includes('УТЁС'), mount2.label)
  check('гнездо: посадка на треногу (onTower=false)', mount2.manning && mount2.tower === false, JSON.stringify(mount2))
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // прицел поверх мешков, лёгкий наклон вниз
    g.player.pitch = -0.35
    g.update()
  })
  await sleep(600)
  await snap(page, 'v36_nest_day.jpg', 'гнездо базы «ЩИТ»: тренога за мешками, короб с лентой')
  await page.keyboard.press('KeyF')
  await sleep(200)

  // ---------- 10. миникарта ----------
  await page.keyboard.press('m'); await sleep(900)
  await snap(page, 'v36_map.jpg', 'карта: ромбики «УТЁСОВ» на вышках ИТК-9 и базе «ЩИТ»')
  await page.keyboard.press('m'); await sleep(300)

  check('0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | '))
  const fails = results.filter(r => !r.ok).length
  console.log(`\nИТОГ: ${results.length - fails}/${results.length}`)
  await browser.close()
  process.exit(fails ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
