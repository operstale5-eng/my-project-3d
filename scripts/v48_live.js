// ============================================================
// v48_live.js — ЖИВЫЕ проверки v48 «ФАРВАТЕР» (dev на :3000):
//  1. МИНimap-СТРЕЛКА: пиксельный разбор канваса большой карты —
//     yaw=0 → остриё ВВЕРХ, yaw=π → ВНИЗ, yaw=π/2 → ВЛЕВО
//     (v48-фикс «стрелка ровно назад»)
//  2. ШХЕРЫ: навигатор называет островки по именам, лут заспавнен,
//     снимки Беляка/вельбота/схрона
//  3. КАТЕР «СТРИЖ» у пирса Каменки: посадка из воды, ход на запад,
//     «мель» у шхеры, высадка в воду
//  4. ДВОЙНОЕ СОСТОЯНИЕ: за рулём у «УТЁСА» F = выход, турель
//     не занимается (v48-фикс «два сиденья одновременно»)
//  5. 0 ошибок страницы
// Запуск: node scripts/v48_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = require('http').get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const DIR = '/home/z/my-project/download/v48'
fs.mkdirSync(DIR, { recursive: true })

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev не отвечает')
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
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
  check('матч поднят, десант', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')
  // нейтрализуем опасности и поднимаем туман для снимков
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(600)

  // ============================================================
  // 1. МИНИКАРТА: стрелка игрока (v48-фикс «стрелка назад»).
  // Малая карта (190×190, живая в углу): стрелка в центре (95,95),
  // 10×13 px. Форма несимметрична (основание шире) — замеряем
  // ЦЕНТРОИД белых пикселей относительно центра: остриё ВВЕРХ →
  // центроид НИЖЕ (основание внизу); ВНИЗ → выше; ВЛЕВО → правее
  // ============================================================
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-700, -1.2, 300); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    g.update()
  })
  await sleep(700)
  // геометрия стрелки: путь (0,−7)→(±5,6) с выемкой (0,3) вокруг
  // центра (95,95). Полосы: верх 88..92 / низ 97..101, лево/право так
  // же. Основание (широкое) в 2.5-3 раза массивнее острия — читаем
  // соотношение масс крайних полос: куда основание — туда и «хвост»,
  // остриё — в противоположную сторону
  const arrowAt = yaw => page.evaluate(async yv => {
    const g = window.__gameRef.current
    g.player.yaw = yv
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    const cv = [...document.querySelectorAll('canvas')].find(c => c.width === 190)
    if (!cv) return null
    const ctx = cv.getContext('2d')
    const { data } = ctx.getImageData(82, 82, 26, 26)
    let top = 0, bot = 0, left = 0, right = 0, n = 0
    for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) {
      const i = (y * 26 + x) * 4
      if (data[i] > 190 && data[i + 1] > 190 && data[i + 2] > 190) {
        n++
        const cy = y + 82, cx = x + 82
        if (cy <= 92) top++
        else if (cy >= 97) bot++
        if (cx <= 92) left++
        else if (cx >= 97) right++
      }
    }
    return { n, top, bot, left, right }
  }, yaw)
  const a0 = await arrowAt(0)
  check('миникарта: стрелка в кадре', a0 !== null && a0.n >= 15, JSON.stringify(a0))
  if (a0 && a0.n >= 15) {
    const aS = await arrowAt(Math.PI)
    const aW = await arrowAt(Math.PI / 2)
    check('стрелка yaw=0 (север): остриё ВВЕРХ — основание в нижней полосе', a0.bot >= a0.top * 2, `низ ${a0.bot} против верх ${a0.top}`)
    check('стрелка yaw=π (юг): остриё ВНИЗ — основание в верхней полосе', aS.top >= aS.bot * 2, `верх ${aS.top} против низ ${aS.bot}`)
    check('стрелка yaw=π/2 (запад): остриё ВЛЕВО — основание в правой полосе', aW.right >= aW.left * 2, `право ${aW.right} против лево ${aW.left}`)
    // до фикса (rotate(-yaw+π)) стрелка смотрела РОВНО НАЗАД: все три
    // соотношения были бы инвертированы (бот — низ, юг — верх, запад — лево)
  }
  // снимок малой карты в углу (стрелка на север)
  await page.evaluate(() => { window.__gameRef.current.player.yaw = 0 })
  await sleep(400)
  const mmRect = await page.evaluate(() => {
    const cv = [...document.querySelectorAll('canvas')].find(c => c.width === 190)
    const r = cv.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })
  await page.screenshot({ path: `${DIR}/v48_minimap_arrow.jpg`, type: 'jpeg', quality: 90,
    clip: { x: Math.max(0, mmRect.x - 8), y: Math.max(0, mmRect.y - 8), width: mmRect.w + 16, height: mmRect.h + 16 } })
  console.log('снимок: v48_minimap_arrow.jpg')
  // большая карта для отчёта: подписи ШХЕРЫ/КАМЕНЬ/СКАЛА у западной кромки
  await page.keyboard.press('m'); await sleep(800)
  await page.screenshot({ path: `${DIR}/v48_map_shxery.jpg`, type: 'jpeg', quality: 88,
    clip: { x: 290, y: 150, width: 180, height: 420 } })
  console.log('снимок: v48_map_shxery.jpg')
  await page.keyboard.press('m'); await sleep(300)

  // ============================================================
  // 2. ШХЕРЫ: имена + лут + снимки
  // ============================================================
  const islInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const i of g.world ? (g.world.towns ? [] : []) : []) void i
    // ISLETS доступны через импорт мира — читаем по данным игры:
    // навигатор уже ходит по ним; проверяем позициями из мира
    const ISLETS = window.__ISLETS_REF
    return out
  })
  void islInfo
  const names = await page.evaluate(() => {
    const g = window.__gameRef.current
    const res = []
    const spots = [
      { x: -740, z: 570, y: 5.3, wait: 'ШХЕРА «БЕЛЯК»' },
      { x: -740, z: 168, y: 4.0, wait: 'КАМЕНЬ «ГУБАСТЫЙ»' },
      { x: -740, z: -260, y: 4.5, wait: 'РУМБОВСКАЯ СКАЛА' },
    ]
    for (const s of spots) {
      const pl = g.player
      pl.pos.set(s.x, s.y, s.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true; pl.driving = false; pl.riding = false
      g.update()
      const h = g.hudState()
      res.push({ want: s.wait, got: h.place })
    }
    return res
  })
  for (const n of names) check(`навигатор на островке: «${n.want}»`, n.got === n.want, `получили «${n.got}»`)

  const lootInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const centers = [[-740, 570, 25], [-740, 168, 16], [-740, -260, 20]]
    return centers.map(([cx, cz, r]) => ({
      center: `${cx},${cz}`,
      count: g.loot.entities.filter(e => e.alive && Math.hypot(e.pos.x - cx, e.pos.z - cz) < r).length,
      near: g.loot.entities.filter(e => e.alive && Math.hypot(e.pos.x - cx, e.pos.z - cz) < 60)
        .map(e => `(${e.pos.x.toFixed(0)},${e.pos.y.toFixed(1)},${e.pos.z.toFixed(0)}) ${e.item.kind}:${e.item.id}`).slice(0, 4),
    }))
  })
  check('лут на шхерах: на каждом ≥1 точка', lootInfo.every(l => l.count >= 1), JSON.stringify(lootInfo.map(l => ({ c: l.center, n: l.count, near: l.near }))))

  // снимок Беляка с юго-запада (сосны + вельбот + камни)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-775, 2.5, 545); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = Math.atan2(-(-740 + 775), -(570 - 545))
    pl.pitch = 0.08
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v48_belyak.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v48_belyak.jpg')
  // снимок схрона на Румбовской
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-746, 4.6, -252); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = Math.atan2(-6, 8)
    pl.pitch = -0.05
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v48_skhron.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v48_skhron.jpg')

  // ============================================================
  // 3. КАТЕР «СТРИЖ» у пирса Каменки
  // ============================================================
  const boat0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const boats = g.vehicles.vehicles.filter(v => v.kind === 'boat')
    const near = boats.find(v => Math.hypot(v.pos.x + 667, v.pos.z - 477) < 6)
    return { total: boats.length, atPier: !!near, x: near ? +near.pos.x.toFixed(1) : null }
  })
  check('катер: у пирса Каменки стоит «СТРИЖ»', boat0.atPier, `лодок всего ${boat0.total}, у пирса x=${boat0.x}`)

  // прыжок в воду у пирса → посадка
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-668.5, -1.1, 477); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true; pl.driving = false
    g.update()
  })
  const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
  check('катер: подсказка «СЕСТЬ: КАТЕР «СТРИЖ»»', lbl === 'СЕСТЬ: КАТЕР «СТРИЖ»', JSON.stringify(lbl))
  const toast = await page.evaluate(() => window.__gameRef.current.interact())
  check('катер: посадка прошла', await page.evaluate(() => window.__gameRef.current.player.driving === true), JSON.stringify(toast))
  // ход на запад 8 секунд
  const sail = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.occupied)
    const x0 = v.pos.x, z0 = v.pos.z
    g.player.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 160; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
    g.player.keys['KeyW'] = false
    return { dx: v.pos.x - x0, dz: v.pos.z - z0, speed: v.speed }
  })
  check('катер: W 8 c — ушли на запад ≥ 25 м', sail.dx < -25, `Δ=(${sail.dx.toFixed(1)}, ${sail.dz.toFixed(1)}) v=${sail.speed.toFixed(1)}`)

  // курс на Беляк + «мель»
  const aground = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.occupied)
    v.yaw = Math.atan2(-740 - v.pos.x, 570 - v.pos.z)
    g.player.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 400; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
    g.player.keys['KeyW'] = false
    const d = Math.hypot(v.pos.x + 740, v.pos.z - 570)
    return { d, speed: v.speed, x: v.pos.x, z: v.pos.z }
  })
  check('катер: подошёл к шхере и сел на мель (дист ≤ 45 м, v ~ 0)', aground.d <= 45 && Math.abs(aground.speed) < 2.5,
    `дист ${aground.d.toFixed(1)} м, v=${aground.speed.toFixed(2)}`)
  // снимок: вид с катера на шхеру (на мель, нос к берегу)
  await sleep(600)
  await page.screenshot({ path: `${DIR}/v48_boat_approach.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v48_boat_approach.jpg')
  // высадка в воду
  const ex = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.occupied)
    g.vehicles.exitPlayer(v, g.player)
    const pl = g.player
    return { y: pl.pos.y, th: +Math.max(-99, Math.min(99, 0)).toFixed(2), driving: pl.driving, dist: Math.hypot(pl.pos.x + 740, pl.pos.z - 570) }
  })
  check('катер: высадка — в воду (y ∈ [−1.25, 0.6]), за рулём нас нет', ex.driving === false && ex.y >= -1.3 && ex.y <= 0.6, `y=${ex.y.toFixed(2)}, до центра ${ex.dist.toFixed(1)} м`)

  // ============================================================
  // 4. ДВОЙНОЕ СОСТОЯНИЕ: руль + «УТЁС»
  // ============================================================
  const dual = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.turrets[0]
    const pl = g.player
    const out = {}
    // пешком: заступаем
    pl.pos.set(t.x + 1.1, t.floorY + 0.1, t.z + 1.1); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true; pl.driving = false; pl.manning = false
    g.update()
    out.walkIn = g.interact()
    out.mannedWalk = pl.manning === true
    g.interact() // сходим
    out.mannedAfterExit = pl.manning === false
    // «за рулём»: турель НЕ занимается
    pl.driving = true
    out.driveIn = g.interact()
    out.mannedDrive = pl.manning
    pl.driving = false
    return out
  })
  check('турель пешком: заступили', dual.mannedWalk === true && String(dual.walkIn).includes('УТЁС'), JSON.stringify(dual.walkIn))
  check('турель пешком: вышли', dual.mannedAfterExit === true)
  check('ДВОЙНОЕ СОСТОЯНИЕ: за рулём F ≠ турель (manning не включился)', dual.mannedDrive === false && !String(dual.driveIn).includes('УТЁС'), JSON.stringify(dual.driveIn))

  // финальные снимки HUD/карты со стрелкой (малая карта в углу)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-740, 5.4, 570); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = 2.4; pl.pitch = 0
    g.update()
  })
  await sleep(600)
  await page.screenshot({ path: `${DIR}/v48_hud_shxera.jpg`, type: 'jpeg', quality: 85 })
  console.log('снимок: v48_hud_shxera.jpg')

  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  await browser.close()
  const bad = results.filter(r => !r.ok).length
  console.log('')
  console.log(bad === 0 ? `ИТОГ: ${results.length - bad}/${results.length}` : `ИТОГ: ${results.length - bad}/${results.length} (${bad} FAIL)`)
  process.exit(bad === 0 ? 0 : 1)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
