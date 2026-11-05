// ============================================================
// v37 «ЗАПАДНЯ»: пересъёмка скриншотов с исправленными таймингами.
// При ~4 FPS рендер отстаёт от логики: снимок сразу после boom
// ловил ПРОШЛЫЙ кадр (мина ещё лежит). Теперь: подрыв → пауза
// 0.6 с (1-2 кадра рендера, взрыв ещё жив ~3 с real) → снимок.
// Модель — с 1.7 м и питчем −0.40 (диск крупнее в кадре).
// Запуск: node scripts/v37_reshoot.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает на 3000')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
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

  // ускоренный десант ботов
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const exit = g.plane.rampExit()
    for (const b of g.bots.bots) g.bots.jumpIfClose(b, exit.x, exit.z, exit, 0.99)
  })
  for (let i = 0; i < 200; i++) {
    const n = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)).length)
    if (n >= 3) break
    await sleep(400)
  }

  // ---- мина у плаца: игрок в 2.3 м, диск левее центра (не за оружием) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-64, 9.05, 608); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = 0
    pl.inv.mines = 6
    g.mineCd = 0
    g.placeMine()
    g.update()
    const m = g.mines[0]
    // ракурс: мина в 1.6 м (LED различим), диск левее центра — оружие справа не мешает
    pl.pos.set(m.pos.x + 0.55, m.pos.y, m.pos.z - 1.5); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = m.pos.x - pl.pos.x, dz = m.pos.z - pl.pos.z
    const base = Math.atan2(-dx, -dz)
    pl.yaw = base - 0.20
    pl.pitch = -0.46
    g.update()
  })
  // ждём взвод при рендере (медленное игровое время ~0.18×)
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  for (let i = 0; i < 150; i++) {
    const st = await page.evaluate(() => { const m = window.__gameRef.current.mines[0]; return m ? m.armT : -1 })
    if (st <= 0) break
    await sleep(120)
  }
  await snap(page, 'v37_mine_model.jpg', 'модель мины крупно: диск, усики, LED')
  await snap(page, 'v37_hud.jpg', 'HUD: счётчик мин + чип B мина')

  // ---- жертва на мину (мина уже взведена): подрыв в первом же кадре ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const m = g.mines[0]
    const pl = g.player
    // игрок в 4.2 м, чуть сбоку: эпицентр левее трупа в кадре
    pl.pos.set(m.pos.x + 1.0, m.pos.y, m.pos.z - 4.2); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = m.pos.x - pl.pos.x, dz = m.pos.z - pl.pos.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.15
    const bots = g.bots.bots.filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
    const v = bots[0]
    if (!v.waypoint) v.waypoint = v.pos.clone()
    v.pos.set(m.pos.x, m.pos.y, m.pos.z)
    v.state = 'roam'
    v.waypoint.set(m.pos.x, m.pos.y, m.pos.z)
    window.__victim = v
  })
  let boomed = false
  for (let i = 0; i < 100; i++) {
    // держим жертву на диске (бот мог сменить маршрут за кадр)
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current
      const m = g.mines[0]
      if (m && window.__victim && window.__victim.alive) {
        window.__victim.pos.set(m.pos.x, m.pos.y, m.pos.z)
        window.__victim.waypoint.set(m.pos.x, m.pos.y, m.pos.z)
      }
      return g.mineBoomCount
    })
    if (st >= 1) { boomed = true; break }
    await sleep(90)
  }
  console.log('подрыв зафиксирован:', boomed)
  // пауза на кадр рендера (380 мс): огненная фаза ещё жива
  await sleep(380)
  await snap(page, 'v37_boom_bot.jpg', 'подрыв мины ботом: огненный шар и дым у плаца')

  // ---- карта: 4 мины диагональю 70 м (читаются по отдельности) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.inv.mines = 5
    // подход к воротам ИТК-9 с северо-запада: «минированный коридор» (по суше, шаг ~130 м)
    const spots = [[-30, 590], [-80, 540], [-130, 490], [-120, 400]]
    for (const [sx, sz] of spots) {
      pl.pos.set(sx, 9.05, sz - 1); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI; pl.pitch = 0
      g.mineCd = 0
      g.placeMine()
    }
  })
  await sleep(400)
  await page.keyboard.press('m'); await sleep(900)
  const mapState = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { n: g.mines.length, booms: g.mineBoomCount, armT: g.mines[0] ? g.mines[0].armT.toFixed(2) : '-' }
  })
  console.log('карта: состояние мин =', JSON.stringify(mapState))
  await snap(page, 'v37_map_mines.jpg', 'карта M: 4 красных треугольника мин у плаца ИТК-9')
  await page.keyboard.press('m'); await sleep(200)

  console.log('ошибок страницы:', errors.length)
  await browser.close()
  process.exit(errors.length ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
