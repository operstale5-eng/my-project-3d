// v68_live.js — живой тест v68 «КОЛОС»: снос часовни + элеватор.
//  A. ЧАСОВНЯ СНЕСЕНА: __bells нет, лут в округе — только элеватор
//  B. ГЕОМЕТРИЯ: floorHeight — галерея башни 33.58, надсилосная
//     30.94, лестница-обход монотонно поднимается (68 ступеней)
//  C. НОРИЯ: [F] у рычага → ГРОХОТ (runT 4, зерно 8, лента),
//     выбег 4 с → тишина; лейбл подсказывает ПУСК
//  D. ЛУТ: гарантированная аптечка + ≥2 military на силосах
//  E. ЗИПЛАЙН L3 «МАГИСТРАЛЬ»: поездка с крыши ВЫСОТКИ до двора
//     элеватора (≤4.5 м от столбов, vMax ≥8, клиренс ≥1.5)
//  F. СПУСК с галереи силосов: freefall + купол (v58)
//  G. РЕГРЕССИЯ: NaN-чистка, ошибки страницы, FPS
const fs = require('fs')
const log = s => fs.appendFileSync('/tmp/v68_live.log', s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`✓ ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`✗ FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('матч стартовал (фаза plane)', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(370, window.__terr(370, 30) + 2, 30)
    g.matchTime = 210
  })
  await sleep(2500)

  // ============ A. ЧАСОВНЯ СНЕСЕНА ============
  check('A1 колокол/__bells удалён из движка (часовни нет)', await page.evaluate(() => window.__bells) === undefined)
  const flat = await page.evaluate(() => ({
    gy: +window.__terr(370, 30).toFixed(2),
    gyE: +window.__terr(376, 34).toFixed(2),
    gyW: +window.__terr(362, 26).toFixed(2),
  }))
  check('A2 площадка элеватора: флаттен 11.5 наследован', Math.abs(flat.gy - 11.5) < 0.35 && Math.abs(flat.gyE - 11.5) < 0.45 && Math.abs(flat.gyW - 11.5) < 0.45, JSON.stringify(flat))

  // ============ B. ГЕОМЕТРИЯ (floorHeight) ============
  // точки — на серединах маршей/плит МИМО головки нории (центр)
  // и с feetY чуть выше пола (кровли/головка с y1 выше лимита
  // feetY+0.7 не засчитываются — паттерн v53/v66 проб)
  const geo = await page.evaluate(() => {
    const fh = window.__fh
    const gy = 11.5
    return {
      gallery: +fh(367, 30, 34).toFixed(2),                            // плита галереи МИМО головки
      siloGal: +fh(357.5, 29, 31.2).toFixed(2),                       // пол надсилосной галереи
      stair1: +fh(369.6, 34.35, 14.6).toFixed(2),   // марш А юг i=8: 11.5+2.88=14.38
      stair2: +fh(374.35, 30.4, 19.7).toFixed(2),   // марш Б вост i=8: 16.62+2.88=19.5
      stair3: +fh(370.4, 25.65, 24.8).toFixed(2),   // марш В север i=8: 21.76+2.88=24.64
      stair4: +fh(365.65, 30.6, 30.5).toFixed(2),   // марш Г запад i=10: 26.86+3.52=30.38
      bridge: +fh(364.5, 29, 32.5).toFixed(2),      // мост i=3: 30.94+1.28=32.22
      ground: +fh(370, 30, gy + 1).toFixed(2),
    }
  })
  check('B1 галерея башни: floorHeight 33.58 (gy+22.08)', Math.abs(geo.gallery - 33.58) < 0.3, `fh=${geo.gallery}`)
  check('B2 надсилосная галерея: floorHeight 30.94 (gy+19.44)', Math.abs(geo.siloGal - 30.94) < 0.3, `fh=${geo.siloGal}`)
  check('B3 лестница-обход: 4 марша поднимаются зигзагом (14/19.5/24.6/30.4)', geo.stair1 > 13.8 && geo.stair1 < 15.5 && geo.stair2 > 19 && geo.stair2 < 21 && geo.stair3 > 24 && geo.stair3 < 26 && geo.stair4 > 29.5 && geo.stair4 < 31.5,
    `мarsi ${geo.stair1}/${geo.stair2}/${geo.stair3}/${geo.stair4}`)
  check('B4 мост: ступени между 19.44 и 22.08', geo.bridge > 30 && geo.bridge < 34, `fh=${geo.bridge}`)
  check('B5 земля двора: 11.5+0.4 (фундамент-плита)', Math.abs(geo.ground - 11.9) < 0.55, `fh=${geo.ground}`)

  // ============ C. НОРИЯ ============
  const noria = await page.evaluate(() => window.__noria)
  check('C1 __nория жива: лента/зерно/рычаг/lureR 120', !!noria && noria.belt === true && noria.grains >= 8 && noria.lureR === 120, JSON.stringify({ belt: noria?.belt, grains: noria?.grains, lureR: noria?.lureR }))
  const run = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(window.__noria.lever.x, window.__noria.lever.y + 0.2, window.__noria.lever.z + 1.0)
    p.yaw = 0; p.pitch = 0; p.vel.set(0, 0, 0)
    const lbl = String(g.interactLabel())
    const msg = String(g.interact())
    const t1 = window.__noria.runT
    const grains = window.__noria.grains
    return { lbl, msg, t1, grains }
  })
  check('C2 лейбл у рычага: РЫЧАГ НОРИИ: [F] — ПУСК', /РЫЧАГ НОРИИ/.test(run.lbl), `"${run.lbl}"`)
  check('C3 пуск [F]: ГРОХОТ НОРИИ + runT=4 + зерно 8', /ГРОХОТ НОРИИ/.test(run.msg) && run.t1 > 3 && run.grains >= 8, `"${run.msg.slice(0, 40)}" runT=${run.t1}`)
  // ждём выбега 4 с + запас
  await sleep(5300)
  const run2 = await page.evaluate(() => ({ t: window.__noria.runT }))
  check('C4 выбег: runT → 0 (грохот затух)', run2.t === 0, `runT=${run2.t}`)

  // ============ D. ЛУТ ============
  // tier живёт на ENTITY (кольцо редкости), не в item.kind
  const lootElev = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.loot.entities.filter(l => Math.hypot(l.pos.x - 370, l.pos.z - 30) < 26)
      .map(l => ({ tier: l.tier, id: l.item.id, y: +l.pos.y.toFixed(1) }))
  })
  check('D1 гарантированная аптечка в весовой (y≈12)', lootElev.some(l => l.id === 'medkit' && l.y < 14), lootElev.map(l => l.tier[0] + ':' + l.id + '@' + l.y).join(',').slice(0, 100))
  check('D2 военные на галерее силосов: ≥2 (y≈31)', lootElev.filter(l => l.tier === 'military' && l.y > 29).length >= 2, `military@высота=${lootElev.filter(l => l.tier === 'military' && l.y > 29).length}`)
  check('D3 лут-градиент «выше — жирнее»: военные выше 29 м', lootElev.filter(l => l.tier === 'military').every(l => l.y > 29), `military y: ${lootElev.filter(l => l.tier === 'military').map(l => l.y).join('/')}`)

  // ============ E. ЗИПЛАЙН L3 «МАГИСТРАЛЬ» → ЭЛЕВАТОР ============
  const ride = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // крыша ВЫСОТКИ, у анкера-мачты СВ угла
    p.pos.set(487.3, 100.52, 422.6)
    p.vel.set(0, 0, 0); p.grounded = true; p.state = 'ground'
    p.driving = false; p.hp = 100; p.chutePhase = 'none'
    g.update()
    const idx = g.zipline.boardable(p.pos)
    const msg = g.interact()
    const lineName = g.zipline.riding ? g.zipline.lineName : ''
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let vMax = 0, minClr = 99
    for (let f = 0; f < 900 && g.zipline.riding; f++) {
      g.update()
      vMax = Math.max(vMax, g.zipline.speed)
      if (f % 20 === 0 && g.zipline.progress > 0.02 && g.zipline.progress < 0.95) {
        const t = g.zipline.progress
        const cy = 102.3 + (13.2 - 102.3) * t - 3.5 * Math.sin(Math.PI * t)
        minClr = Math.min(minClr, cy - window.__terr(p.pos.x, p.pos.z))
      }
    }
    g.clock.getDelta = orig
    return { idx, msg: String(msg).slice(0, 50), lineName, vMax, minClr, riding: g.zipline.riding, state: p.state, x: p.pos.x, y: p.pos.y, z: p.pos.z, driving: p.driving }
  })
  check('E1 L3 переименован: трос «МАГИСТРАЛЬ» на элеватор', /МАГИСТРАЛЬ/.test(ride.msg) && ride.lineName === 'МАГИСТРАЛЬ', `"${ride.msg}" line="${ride.lineName}"`)
  check('E2 поездка до финиша сама (state ground, не верхом)', ride.riding === false && ride.state === 'ground' && ride.driving === false, `vMax=${ride.vMax.toFixed(1)}, высадка y=${ride.y.toFixed(1)}`)
  const dFin = Math.hypot(ride.x - 384, ride.z - 42)
  check('E3 высадка у приёмных столбов двора ЭЛЕВАТОРА ≤4.5 м', dFin <= 4.5, `${dFin.toFixed(1)} м от (384,42); (${ride.x.toFixed(1)}, ${ride.z.toFixed(1)})`)
  check('E4 разгон vMax ≥ 8 м/с (23% уклон, 393 м)', ride.vMax >= 8, `vMax=${ride.vMax.toFixed(1)}`)
  check('E5 клиренс в езде ≥1.5 м над рельефом', ride.minClr >= 1.5, `min=${ride.minClr.toFixed(1)} м`)

  // ============ F. СПУСК с галереи силосов (freefall + купол) ============
  // паттерн v66 «бэйс-джамп с клети»: сход с опоры — grounded=false,
  // лёгкий толчок вниз; физика сама: state freefall → парашют
  const drop = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(348.5, 31.2, 28.5)   // за западным торцом галереи силосов
    p.vel.set(0, -0.1, 0); p.grounded = false
    p.state = 'ground'; p.driving = false; p.hp = 100; p.chutePhase = 'none'
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let saw = { freefall: false, chute: false }
    for (let f = 0; f < 400; f++) {
      g.update()
      if (p.state === 'freefall') saw.freefall = true
      if (p.state === 'parachute') { saw.chute = true; break }
      if (p.state === 'ground' && f > 3) break
    }
    const endState = p.state
    g.clock.getDelta = orig
    p.hp = 100
    return { saw, endState }
  })
  // с 19.4 м AGL < 110 — автораскрытие купола СРАЗУ (стадии
  // freefall нет: v58 «автораскрытие на 110 м»); требуем купол
  check('F1 спуск с силосов: купол раскрыт (v58, AGL<110 — авто)', drop.saw.chute === true, JSON.stringify(drop.saw) + ' end=' + drop.endState)

  // ============ G. СКРИНШОТЫ ============
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  const shot = async (name, px, py, pz, tx, ty, tz) => {
    await page.evaluate(({ px, py, pz, tx, ty, tz }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz, dy = ty - py
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
      g.debugSkipRender = false
    }, { px, py, pz, tx, ty, tz })
    await sleep(3000)
    await page.screenshot({ path: `download/v68/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    log('shot: ' + name)
  }
  // элеватор с ЮВ: башня + силосы + мост с лентой + зиплайн-столбы
  await shot('v68_elev_se', 396, 11.5 + 3.5, 52, 360, 22, 24)
  // элеватор крупно с запада: арка + табличка-паспорт
  await shot('v68_elev_west', 358, 11.5 + 2.0, 30, 368, 15, 30)
  // лестница-обход + галерея башни (снизу-сбоку)
  await shot('v68_stairs', 382, 11.5 + 2.5, 22, 374, 20, 27)
  // весовая изнутри: шкаф + РЫЧАГ НОРИИ
  await shot('v68_noria', 362.5, 11.5 + 1.8, 43.5, 360.5, 12.9, 40.5)
  // зерно-горка + жёлоб + мешки (север башни)
  await shot('v68_grain', 372, 11.5 + 2.0, 12, 371, 13, 19)
  // надсилосная галерея + мост с ПОЛОСАТОЙ ЛЕНТОЙ
  await shot('v68_gallery', 356.6, 30.94 + 1.7, 33.5, 366, 24, 29)

  // ============ H. NaN / ошибки / FPS ============
  const health = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const bad = [p.pos.x, p.pos.y, p.pos.z, p.hp].some(v => !isFinite(v))
    return { bad, phase: g.phase }
  })
  check('H1 NaN нет, игрок жив', !health.bad, `phase=${health.phase}`)
  check('H2 ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))
  const fps = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true   // цикл БЕЗ рендера — логика
    let frames = 0
    return new Promise(res => {
      const t0 = performance.now()
      const tick = () => { frames++; if (performance.now() - t0 >= 2000) res(frames / 2); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
  })
  check('H3 FPS ≥ 30 (цикл без рендера)', fps >= 30, `${fps.toFixed(0)} fps`)
  await browser.close()
  log(`\n=== v68_live: ${pass}/${pass + fail} ===`)
  if (fail > 0) process.exitCode = 1
}
main().catch(e => { log('ERR ' + e.message); process.exit(1) })
