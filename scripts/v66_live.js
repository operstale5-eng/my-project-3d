// v66_live.js — живой тест v66 «ЭТАЖИ»: комнаты на всех 30 этажах
//  1. __hoists: 2 маршрута — подъёмник v65 (1/10/20/КРЫША) жив +
//     КРАН-ЛЮЛЬКА (crane, ЗЕМЛЯ/СТРЕЛА 89 м)
//  2. ПЕРЕКРЫТИЯ: floorHeight на ВСЕХ этажах 2..30 в 4 комнатах
//     (сэмплы вне реквизита) = LVL(k); палубы 10/20 совпадают
//  3. ШАХТА/ЛЕСТНИЦА: площадки/ступени зигзага (этаж 15):
//     монотонный набор высоты 52.8 → 55.5; площадка этажа = L
//  4. ПЕРЕГОРОДКИ: resolveCollisions — глухая стена выталкивает,
//     проём 1.1 — проходим; межкомнатная секции A — глухая
//  5. 1-й этаж «ЩИТОВАЯ»: сейф «ШИФР» (14-й по счёту), [F] у него
//  6. КРАН-ЛЮЛЬКА: [F] → «К СТРЕЛЕ (89 М)», поездка стоя (~28 с),
//     прибытие cageY=99.5; шаг с клети → свободное падение v58
//  7. СТОЯНИЕ на 15-м этаже (не проваливается к рельефу)
//  8. ЛУТ: ≥15 предметов в стройплощадке (x 452..504, z 408..462);
//     ГАРАНТИРОВАННАЯ аптечка бригады на 15-м (y≈52.75); военный
//     лут на верхних этажах (y>73)
//  9. ГОРОДОК: стены вагонов — коллайдеры (выталкивают)
// 10. РЕГРЕССИЯ: NaN-чистка, ошибки страницы, FPS ≥ 30
const fs = require('fs')
const log = s => fs.appendFileSync('/tmp/v66_live.log', s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`✓ ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`✗ FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function main() {
  fs.writeFileSync('/tmp/v66_live.log', '')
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
    p.pos.set(478, window.__terr(478, 428) + 2, 428)
    g.matchTime = 210
  })
  await sleep(2500)

  // ---- 1. ДВА вертикальных маршрута ----
  const ho = await page.evaluate(() => {
    const hs = window.__hoists
    const ho0 = hs[0], ho1 = hs[1]
    return hs.map(h => ({
      crane: !!h.crane,
      stops: h.stops.map(y => +y.toFixed(1)),
      floors: h.floors.join(),
      stopIdx: h.stopIdx, dir: h.dir, moving: h.moving,
      cageY: +h.cageY.toFixed(2), speed: h.speed,
      cageInScene: !!h.cage && h.cage.parent && h.cage.parent.type === 'Scene',
    }))
  })
  check('2 маршрута: подъёмник v65 жив (1/10/20/КРЫША, клетка в scene)',
    ho.length === 2 && ho[0].crane === false && ho[0].stops.join() === '10.5,37.5,67.5,100.5' && ho[0].floors === '1,10,20,30' && ho[0].cageInScene,
    JSON.stringify(ho[0]))
  check('КРАН-ЛЮЛЬКА: crane=true, остановки 10.5/99.5 = ЗЕМЛЯ/СТРЕЛА(89), скорость 3.2',
    ho[1].crane === true && ho[1].stops.join() === '10.5,99.5' && ho[1].floors === '0,89' && ho[1].speed === 3.2 && ho[1].cageInScene,
    JSON.stringify(ho[1]))
  check('кран-люлька на земле (stopIdx 0, не едет)', ho[1].stopIdx === 0 && !ho[1].moving && Math.abs(ho[1].cageY - 10.5) < 0.05)

  // ---- 2. ПЕРЕКРЫТИЯ: floorHeight на всех этажах 2..30 ----
  const floors = await page.evaluate(() => {
    const bad = []
    // сэмплы в 4 комнатах (вне реквизита): A-север / юг / C-север / ЮЗ
    const S = [[476.5, 425.8], [481.0, 433.4], [488.5, 426.8], [468.2, 433.8]]
    for (let k = 2; k <= 30; k++) {
      const L = 10.5 + 3 * (k - 1)
      for (const [x, z] of S) {
        const fh = window.__fh(x, z, L + 0.5)
        if (Math.abs(fh - L) > 0.06) bad.push(`k${k}@${x},${z}: ${+fh.toFixed(2)} (ожидалось ${L})`)
      }
    }
    return { bad, checked: 29 * 4 }
  })
  check('ПЕРЕКРЫТИЯ: floorHeight = LVL(k) на ВСЕХ 29 этажах × 4 комнаты (116 сэмплов)',
    floors.bad.length === 0, `bad=${floors.bad.length}/${floors.checked}` + (floors.bad.length ? ' ' + floors.bad.slice(0, 4).join('; ') : ''))

  // ---- 3. ШАХТА/ЛЕСТНИЦА (этаж 15, L=52.5): зигзаг ----
  const stair = await page.evaluate(() => {
    const L = 52.5
    const s = []
    // марш A (запад, вверх на север): ступени 0/2
    s.push(+window.__fh(467.95, 426.275, L + 0.4).toFixed(2))
    s.push(+window.__fh(467.95, 425.375, L + 1.0).toFixed(2))
    // разворот у северного фасада
    s.push(+window.__fh(468.65, 423.025, L + 1.7).toFixed(2))
    // марш B (восток, вверх на юг): ступени 0/2/4
    s.push(+window.__fh(469.35, 424.475, L + 1.9).toFixed(2))
    s.push(+window.__fh(469.35, 425.375, L + 2.5).toFixed(2))
    s.push(+window.__fh(469.35, 426.275, L + 3.1).toFixed(2))
    // площадка этажа 16 (верх = L+3)
    s.push(+window.__fh(468.65, 427.1, L + 3.4).toFixed(2))
    return s
  })
  check('ЛЕСТНИЦА 15→16: монотонный зигзаг 52.8 → 55.5 (ступени+разворот)',
    stair.join() === '52.8,53.4,54,54.3,54.9,55.5,55.5', stair.join())

  // ---- 4. ПЕРЕГОРОДКИ: коллайдеры стен/проёмов (этаж 15) ----
  const walls = await page.evaluate(() => {
    const L = 52.5
    const mk = (x, z) => ({ x, y: L + 1.7, z })
    // межкомнатная секции A — ГЛУХАЯ в x 475.6 (дверь в 473.5)
    const wA = mk(475.6, 428.3)
    window.__rc2(wA, 0.4, 1.7, L)
    const wallA = Math.abs(wA.z - 428.3) > 0.05
    // дверь секции A (x 473.5) — ПРОХОД (не выталкивает по Z)
    const dA = mk(473.5, 428.3)
    window.__rc2(dA, 0.4, 1.7, L)
    const doorA = Math.abs(dA.z - 428.3) <= 0.1 && Math.abs(dA.x - 473.5) <= 0.2
    // поперечная 1 (x 477.8): нечётный этаж — север ГЛУХАЯ, юг с дверью 431.5
    const wX = mk(477.8, 424.5)
    window.__rc2(wX, 0.4, 1.7, L)
    const wallX = Math.abs(wX.x - 477.8) > 0.05
    const dX = mk(477.8, 431.5)
    window.__rc2(dX, 0.4, 1.7, L)
    const doorX = Math.abs(dX.x - 477.8) <= 0.1 && Math.abs(dX.z - 431.5) <= 0.2
    // стена вагона-прорабской городка (восточная, x 490)
    const wV = mk(490.0, 452.5)
    wV.y = 11.5
    window.__rc2(wV, 0.4, 1.7, 10.5)
    const wallV = Math.abs(wV.x - 490.0) > 0.05
    return { wallA, doorA, wallX, doorX, wallV }
  })
  check('перегородка секции A — ГЛУХАЯ в 475.6 (выталкивает из стены)', walls.wallA)
  check('проём секции A (x 473.5, 1.1 м) — ПРОХОДИМ', walls.doorA)
  check('поперечная 477.8 север — ГЛУХАЯ (нечётный этаж), юг — дверь 431.5',
    walls.wallX && walls.doorX)
  check('городок: стена вагона-прорабской — коллайдер (выталкивает)', walls.wallV)

  // ---- 5. ЩИТОВАЯ: сейф ----
  const safe = await page.evaluate(() => {
    const s = window.__safes.find(s => Math.abs(s.x - 467) < 0.3 && Math.abs(s.z - 433.6) < 0.3 && Math.abs(s.y - 10.7) < 0.5)
    return { found: !!s, n: window.__safes.length, dial: s ? s.dial : -1 }
  })
  check('СЕЙФ «ШИФР» в щитовой ЮЗ-угол (467, 433.6 — вне цинка v65), всего сейфов ≥ 14', safe.found && safe.n >= 14, JSON.stringify(safe))
  const safeClick = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    // чистая точка к СЕВЕРУ от сейфа (цинк v65 468.3×433.5 не задет)
    p.pos.set(467.2, 10.7, 432.6)
    p.yaw = 2.94
    return g.interact()
  })
  check('[F] у сейфа щитовой: диск крутится (ДИСК 1/4)', /СЕЙФ «ШИФР»: ДИСК 1\/4/.test(String(safeClick)), String(safeClick))

  // ---- 6. КРАН-ЛЮЛЬКА: поездка к стреле ----
  const craneGo = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(477.5, 10.5, 415)
    p.yaw = Math.PI / 2; p.pitch = 0
    return g.interact()
  })
  check('[F] в кран-люльке: «К СТРЕЛЕ (89 М)»', /КРАН-ЛЮЛЬКА: К СТРЕЛЕ \(89 М\)/.test(String(craneGo)), String(craneGo))
  await sleep(3000)
  const craneRide = await page.evaluate(() => {
    const h = window.__hoists[1]
    const p = window.__gameRef.current.player
    return { moving: h.moving, cageY: +h.cageY.toFixed(2), py: +p.pos.y.toFixed(2), state: p.state }
  })
  check('кран едет (moving, ~6 м пройдено), игрок стоит на платформе',
    craneRide.moving && craneRide.cageY > 15 && Math.abs(craneRide.py - craneRide.cageY) < 0.5 && craneRide.state === 'ground',
    JSON.stringify(craneRide))
  // 89 м / 3.2 м/с ≈ 28 с (+запас)
  await sleep(29000)
  const craneTop = await page.evaluate(() => {
    const h = window.__hoists[1]
    const p = window.__gameRef.current.player
    return { stopIdx: h.stopIdx, dir: h.dir, cageY: +h.cageY.toFixed(2), py: +p.pos.y.toFixed(2), moving: h.moving }
  })
  check('СТРЕЛА достигнута: stopIdx=1, cageY=99.5, игрок у стрелы, dir развернулся',
    craneTop.stopIdx === 1 && Math.abs(craneTop.cageY - 99.5) < 0.06 && !craneTop.moving && craneTop.dir === -1 && Math.abs(craneTop.py - 99.5) < 0.6,
    JSON.stringify(craneTop))
  // бэйс-джамп с клети (север, за бортом)
  await page.evaluate(() => {
    const p = window.__gameRef.current.player
    p.pos.set(477.5, 99.4, 413.5)
    p.grounded = false
    p.vel.y = -0.1
    return true
  })
  await sleep(500)
  const craneJump = await page.evaluate(() => {
    const p = window.__gameRef.current.player
    return { state: p.state, y: +p.pos.y.toFixed(1) }
  })
  check('шаг с клети у стрелы → свободное падение (v58 купол поймает)',
    (craneJump.state === 'freefall' || craneJump.state === 'parachute') && craneJump.y > 95,
    JSON.stringify(craneJump))

  // ---- 7. СТОЯНИЕ на 15-м этаже (не проваливается) ----
  await page.evaluate(() => {
    const p = window.__gameRef.current.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(476.5, 54.2, 425.8)
    p.vel.y = 0
  })
  await sleep(700)
  const stand = await page.evaluate(() => {
    const p = window.__gameRef.current.player
    return { y: +p.pos.y.toFixed(2), state: p.state, terr: +window.__terr(p.pos.x, p.pos.z).toFixed(1) }
  })
  check('игрок СТОИТ на 15-м этаже (py=52.5, не упал на рельеф 10.5)',
    stand.state === 'ground' && Math.abs(stand.y - 52.5) < 0.35, JSON.stringify(stand))

  // ---- 8. ЛУТ: плотность + гарантии ----
  const loot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = []
    for (const e of g.loot.entities) {
      if (e.pos.x > 452 && e.pos.x < 504 && e.pos.z > 408 && e.pos.z < 462) {
        near.push({ y: +e.pos.y.toFixed(1), tier: e.tier, kind: e.item.kind, id: e.item.id })
      }
    }
    return near
  })
  check('лут в стройплощадке (вкл. городок) ≥ 15 предметов', loot.length >= 15, `n=${loot.length}`)
  const medkit15 = loot.filter(l => l.kind === 'heal' && l.id === 'medkit' && Math.abs(l.y - 52.75) < 1.5)
  check('ГАРАНТИРОВАННАЯ аптечка бригады на 15-м этаже (y≈52.75)', medkit15.length === 1, JSON.stringify(medkit15))
  const topMil = loot.filter(l => l.y > 73 && l.tier === 'military')
  check('военный лут на верхних этажах (21+, y>73) есть', topMil.length >= 1, `n=${topMil.length}`)
  const floorLoot = loot.filter(l => l.y > 12 && l.y < 98)
  check('лут на этажах 2..30 распределён по высоте (≥ 10 в диапазоне 13..97)',
    floorLoot.length >= 10, `n=${floorLoot.length}`)

  // ---- 9. РЕГРЕССИЯ: NaN/ошибки/FPS ----
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const nan = []
    const p = g.player
    for (const k of ['pos', 'vel']) {
      const v = p[k]
      if ([v.x, v.y, v.z].some(Number.isNaN)) nan.push('player.' + k)
    }
    const botsAlive = g.bots ? g.bots.bots.filter(b => b.hp > 0).length : 0
    return { nan, botsAlive }
  })
  check('NaN-чистка (pos/vel игрока)', reg.nan.length === 0, reg.nan.join())
  const fps = await page.evaluate(() => new Promise(res => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    let frames = 0
    const t0 = performance.now()
    const tick = () => {
      frames++
      if (performance.now() - t0 > 2000) res(frames / 2)
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  check('FPS (цикл без рендера, 30 этажей коллайдеров) ≥ 30', fps >= 30, `${fps.toFixed(0)} fps`)
  check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  const txt = fs.readFileSync('/tmp/v66_live.log', 'utf8')
  console.log(txt)
  console.log(`\n=== v66_live: ${pass}/${pass + fail} ===`)
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('CRASH', e); process.exit(2) })
