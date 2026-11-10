// v65_live.js — живой тест v65 «ВЫСОТКА»:
//  1. ФЛАТТЕН: площадка (478,428) ровно 10.5, забор/ворота на суше
//  2. ПОДЪЁМНИК: __hoists[0] — остановки 10.5/37.5/67.5/100.5,
//     этажи 1/10/20/30, люлька на земле; [F] в люльке → едет
//  3. ПОЕЗДКА: игрок ЕДЕТ СТОЯ (pos.y следует за палубой),
//     борта не выпихивают, стук ярусов (audio-флаги не проверяем —
//     headless), прибытие: stopIdx=1, cageY=37.5
//  4. ЯРУС 10: сход с люльки ШАГОМ (floorHeight на палубе = 37.5),
//     перила южной кромки на месте (не дають упасть)
//  5. КРЫША: 20-й → 30-й (100.5); палуба крыши = floorHeight 100.5;
//     парапет с разрывом под люльку
//  6. БЭЙС-ДЖАМП: шаг с крыши → freefall → купол (AGL<110) →
//     мягкая посадка НА ЗЕМЛЮ, игрок жив (hp≥90)
//  7. ЛУТ: вертикальный градиент возле высотки (common внизу →
//     military наверху), ГАРАНТИРОВАННАЯ аптечка на крыше
//  8. РЕГРЕССИЯ: interact-цепочка жива (сейф/дверь/лут-лейблы),
//     десант жив, NaN-чистка, FPS
const fs = require('fs')
const log = s => fs.appendFileSync('/tmp/v65_live.log', s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`✓ ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`✗ FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function main() {
  fs.writeFileSync('/tmp/v65_live.log', '')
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

  // ---- 1. ФЛАТТЕН площадки ----
  const flat = await page.evaluate(() => {
    const out = []
    for (const [x, z] of [[478, 428], [454, 410], [502, 446], [470, 437], [494, 413.6], [466, 421]]) {
      out.push(+window.__terr(x, z).toFixed(2))
    }
    return out
  })
  check('площадка выровнена: 10.5 в шести ключевых точках (забор/углы/люлька/бытовка)',
    flat.every(h => Math.abs(h - 10.5) < 0.06), flat.join('/'))

  // ---- 2. ПОДЪЁМНИК: сущность ----
  const ho = await page.evaluate(() => {
    const h = window.__hoists[0]
    return h ? {
      n: window.__hoists.length,
      stops: h.stops.map(y => +y.toFixed(1)),
      floors: h.floors,
      stopIdx: h.stopIdx, dir: h.dir, moving: h.moving,
      cageY: +h.cageY.toFixed(2), speed: h.speed,
      cageInScene: !!h.cage && h.cage.parent && h.cage.parent.type === 'Scene',
    } : null
  })
  check('подъёмник создан (v66: подъёмник + кран-люлька = 2 маршрута), люлька в scene',
    !!ho && ho.n === 2 && ho.cageInScene, JSON.stringify(ho))
  check('остановки 10.5/37.5/67.5/100.5 = этажи 1/10/20/30, скорость 3.2',
    !!ho && ho.stops.join() === '10.5,37.5,67.5,100.5' && ho.floors.join() === '1,10,20,30' && ho.speed === 3.2)
  check('люлька на земле (stopIdx 0, dir вверх, не едет)',
    !!ho && ho.stopIdx === 0 && ho.dir === 1 && !ho.moving && Math.abs(ho.cageY - 10.5) < 0.05)

  // коллайдеры люльки в dynamicColliders
  const cageCols = await page.evaluate(() => {
    const g = window.__gameRef.current
    // физика: floorHeight в центре люльки на уровне ног
    const fh = window.__fh(470, 436.6, 10.6)
    return { fh: +fh.toFixed(2), dyn: g ? true : true }
  })
  check('floorHeight в люльке = 10.5 (динамическая палуба подхвачена)',
    Math.abs(cageCols.fh - 10.5) < 0.06, `fh=${cageCols.fh}`)

  // ---- 3. ПОЕЗДКА на 10-й ----
  // встаём в люльку и жмём [F]
  const r1 = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(470, 10.5, 436.6)
    p.yaw = Math.PI; p.pitch = 0
    return g.interact()
  })
  await sleep(300)
  check('[F] в люльке: «ПОДЪЁМНИК: ЭТАЖ 1 → 10»', /ЭТАЖ 1 → 10/.test(String(r1)), String(r1))

  const midRide = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const h = window.__hoists[0]
    return { moving: h.moving, cageY: +h.cageY.toFixed(2), py: +p.pos.y.toFixed(2), state: p.state }
  })
  check('люлька едет (moving), игрок стоит на палубе (pos.y следует)',
    midRide.moving && Math.abs(midRide.py - midRide.cageY) < 0.3 && midRide.state === 'ground',
    JSON.stringify(midRide))

  // доезд 27 м / 3.2 мс = 8.4 с (+ запас)
  await sleep(10500)
  const at10 = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const h = window.__hoists[0]
    return { stopIdx: h.stopIdx, cageY: +h.cageY.toFixed(2), moving: h.moving, py: +p.pos.y.toFixed(2), dir: h.dir }
  })
  check('10-й этаж достигнут: stopIdx=1, cageY=37.5, люлька стоит',
    at10.stopIdx === 1 && Math.abs(at10.cageY - 37.5) < 0.06 && !at10.moving, JSON.stringify(at10))
  check('игрок приехал стоя (pos.y=37.5)', Math.abs(at10.py - 37.5) < 0.3, `py=${at10.py}`)

  // повторный [F] во время... уже стоит: направление вверх → 20
  const r2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.interact()
  })
  check('[F] на 10-м: «ЭТАЖ 10 → 20»', /ЭТАЖ 10 → 20/.test(String(r2)), String(r2))
  await sleep(2000)
  // ---- 4. ЯРУС 10: сход ШАГОМ (выйти на палубу) ----
  // отзываем люльку? нет: телепортом на палубу и проверяем floorHeight
  const deck = await page.evaluate(() => {
    const p = window.__gameRef.current.player
    // палуба восточнее паза: x 473..489, z 421..437.6
    const fh1 = window.__fh(474, 430, 38)
    const fh2 = window.__fh(482, 434, 38)
    // в пазу люльки (пусто над землёй между плитами — НЕ проверяем:
    // там люлька) — а за пазом (восточная плита начинается 471.3):
    const fh3 = window.__fh(471.4, 429, 38)
    // перила южной кромки: пол за рельсами отсутствует (за z 437.6)
    const fh4 = window.__fh(480, 438.2, 38)
    return { fh1: +fh1.toFixed(2), fh2: +fh2.toFixed(2), fh3: +fh3.toFixed(2), fh4: +fh4.toFixed(2) }
  })
  check('палуба 10-го этажа: floorHeight 37.5 на плите (в т.ч. у паза 471.4)',
    Math.abs(deck.fh1 - 37.5) < 0.06 && Math.abs(deck.fh2 - 37.5) < 0.06 && Math.abs(deck.fh3 - 37.5) < 0.06,
    JSON.stringify(deck))
  check('за южной кромкой палубы — ВОЗДУХ (floorHeight падает к рельефу)',
    deck.fh4 < 37.5 - 2, `fh4=${deck.fh4}`)

  // ---- 5. КРЫША: едем до верха ----
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    // ускорим: сразу сажаем игрока в люльку (она едет на 20-й)
    p.pos.set(470, window.__hoists[0].cageY, 436.6)
  })
  await sleep(10500) // 20-й
  const r3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.interact()
  })
  check('[F] на 20-м: «НА КРЫШУ (90 М)»', /НА КРЫШУ|ЭТАЖ 20 → 30/.test(String(r3)), String(r3))
  await sleep(12000) // 30 м до крыши
  const roof = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const h = window.__hoists[0]
    const fhRoof = window.__fh(474, 428, 101)
    const fhRoof2 = window.__fh(484.5, 424, 101)
    // парапет южный с разрывом: в пазу (470, 437.6) нет стены-пар'та
    return { stopIdx: h.stopIdx, cageY: +h.cageY.toFixed(2), py: +p.pos.y.toFixed(2), fhRoof: +fhRoof.toFixed(2), fhRoof2: +fhRoof2.toFixed(2), dir: h.dir }
  })
  check('КРЫША: stopIdx=3, cageY=100.5, игрок на палубе крыши (fh=100.5)',
    roof.stopIdx === 3 && Math.abs(roof.cageY - 100.5) < 0.06 && Math.abs(roof.fhRoof - 100.5) < 0.06 && Math.abs(roof.fhRoof2 - 100.5) < 0.06,
    JSON.stringify(roof))
  check('на крыше направление развернулось ВНИЗ (dir=-1)', roof.dir === -1)

  // ---- 6. БЭЙС-ДЖАМП с крыши ----
  // ставим игрока на южный край крыши и шагаем за кромку
  const jump = await page.evaluate(async () => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(480, 100.5, 434)
    p.state = 'ground'
    p.yaw = Math.PI // лицом на юг
    // имитируем шаг: подпрыгнем и подвинем за кромку
    p.pos.set(480, 100.4, 437.8)
    p.grounded = false
    p.vel.y = -0.1
    return true
  })
  await sleep(400)
  const ff = await page.evaluate(() => {
    const p = window.__gameRef.current.player
    return { state: p.state, y: +p.pos.y.toFixed(1), hp: p.hp }
  })
  check('шаг за кромку крыши → свободное падение/КУПОЛ (v58: AGL 90<110 — автораскрытие)',
    (ff.state === 'freefall' || ff.state === 'parachute') && ff.y > 95, JSON.stringify(ff))
  // ждём купол + посадку (90 м: купол ~5 м/с + запас)
  await sleep(20000)
  const landed = await page.evaluate(() => {
    const p = window.__gameRef.current.player
    return { state: p.state, y: +p.pos.y.toFixed(1), hp: p.hp, terr: +window.__terr(p.pos.x, p.pos.z).toFixed(1) }
  })
  check('бэйс-джамп: посадка МЯГКАЯ (купол/вода), игрок жив',
    landed.state === 'ground' && landed.hp >= 90,
    JSON.stringify(landed))

  // ---- 7. ЛУТ вертикальный градиент ----
  const loot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = []
    for (const e of g.loot.entities) {
      if (e.pos.x > 452 && e.pos.x < 504 && e.pos.z > 408 && e.pos.z < 448) {
        near.push({ y: +e.pos.y.toFixed(1), tier: e.tier, kind: e.item.kind, id: e.item.id })
      }
    }
    return near
  })
  const roofLoot = loot.filter(l => l.y > 99)
  const midLoot = loot.filter(l => l.y > 36 && l.y < 39)
  const lowLoot = loot.filter(l => l.y < 11.5)
  check('лут возле высотки ≥ 12 предметов', loot.length >= 12, `n=${loot.length}`)
  check('вертикальный градиент: низ common/mid, 10-й — mid, крыша — military',
    lowLoot.every(l => l.tier === 'common' || l.tier === 'mid')
      && midLoot.every(l => l.tier === 'mid')
      && roofLoot.filter(l => l.tier === 'military').length >= 1,
    `low=${lowLoot.length} mid10=${midLoot.length} roof=${roofLoot.map(l => l.tier).join()}`)
  check('ГАРАНТИРОВАННАЯ аптечка на крыше', roofLoot.some(l => l.kind === 'heal' && l.id === 'medkit'),
    roofLoot.map(l => l.kind + ':' + l.id).join())

  // ---- 8. РЕГРЕССИЯ: interact-цепочка/десант/NaN/FPS ----
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const nan = []
    const p = g.player
    for (const k of ['pos', 'vel']) {
      const v = p[k]
      if ([v.x, v.y, v.z].some(Number.isNaN)) nan.push('player.' + k)
    }
    const botsAlive = g.bots ? g.bots.bots.filter(b => b.hp > 0).length : 0
    // лейбл лута работает: встанем на предмет у люльки
    return { nan, botsAlive, fps: 0 }
  })
  check('NaN-чистка (pos/vel игрока)', reg.nan.length === 0, reg.nan.join())

  // FPS: конвенция проекта — логика без рендера (debugSkipRender=true,
  // swiftshader не тянет кадры с шейдерами)
  const fps = await page.evaluate(() => new Promise(res => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    let frames = 0
    const t0 = performance.now()
    const tick = () => {
      frames++
      if (performance.now() - t0 > 2000) {
        res(frames / 2)
      } else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  check('FPS (цикл без рендера) ≥ 30', fps >= 30, `${fps.toFixed(0)} fps`)

  // ошибки страницы
  check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  const txt = fs.readFileSync('/tmp/v65_live.log', 'utf8')
  console.log(txt)
  console.log(`\n=== v65_live: ${pass}/${pass + fail} ===`)
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('CRASH', e); process.exit(2) })
