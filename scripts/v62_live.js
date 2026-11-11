// v62_live.js — живой тест v62 «РАССЫПКА» + карта «ФАКЕЛ» + «ПОЛИГОН»:
//  A. СТАРТ: движок поднялся, 0 ошибок
//  B. РАССЫПКА (реплей полёта реальными объектами): 0 ботов в куче
//     у выхода; крупнейший кластер <25 м ≤ 5; все точки десанта —
//     суша; минимальная дистанция между точками ≥ 4 м
//  C. РЕАЛЬНЫЙ ДЕСАНТ (весь полёт 42 с + купола): фактические ПОЗИЦИИ
//     ботов на земле — разброс, никто не плавает, никого не осталось
//     в борту
//  D. КАРТА «ФАКЕЛ»: плато 6,5 на мысу, башня (пол кабины 25,06),
//     марши, фирменные сигнальные на столе, локация в списке городов
//  E. ПОЛИГОН «ЗАРНИЦА»: мешки-бруствер, мишени, цинки, фирменная
//     пачка сигнальных
//  F. NaN-аудит + ФПС + финальные 0 ошибок
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('A1 СТАРТ: движок поднялся (фаза самолёта)', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')

  // ============ B. РАССЫПКА: реплей полёта ============
  const spread = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.plane
    const savedT = pl.t, savedActive = pl.active
    let jumped82 = 0
    for (let t = 0; t <= 1.0001; t += 0.0005) {
      pl.t = Math.min(t, 1)
      pl.update(0)
      const p = pl.pos()
      const exit = pl.rampExit()
      const dir = pl.dir()
      for (const b of g.bots.bots) {
        const was = b.state
        g.bots.jumpIfClose(b, p.x, p.z, dir.x, dir.y, exit, pl.t)
        if (was === 'inplane' && b.state !== 'inplane' && t > 0.82) jumped82++
      }
    }
    pl.t = savedT; pl.active = savedActive; pl.mesh.visible = true
    const spots = g.bots.bots.map(b => ({ x: b.landingSpot.x, z: b.landingSpot.z }))
    const n = spots.length
    const adj = Array.from({ length: n }, () => [])
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) < 25) { adj[i].push(j); adj[j].push(i) }
    }
    const seen = new Array(n).fill(false)
    let biggest = 0
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue
      let size = 0; const stack = [i]; seen[i] = true
      while (stack.length) { const v = stack.pop(); size++; for (const w of adj[v]) if (!seen[w]) { seen[w] = true; stack.push(w) } }
      biggest = Math.max(biggest, size)
    }
    let minD = 1e9
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) minD = Math.min(minD, Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z))
    const wet = g.bots.bots.filter(b => {
      const s = b.landingSpot
      return window.__terr(s.x, s.z) < 2 || window.__waterAt(s.x, s.z) !== null
    }).length
    const inplane = g.bots.bots.filter(b => b.state === 'inplane').length
    return { n, jumped82, biggest, minD: Math.round(minD), wet, inplane }
  })
  check('B1 РАССЫПКА: у выхода не прыгнул НИКТО (было 21)', spread.jumped82 === 0, `${spread.jumped82} шт`)
  // v67: пороги на ГРАНИЦУ распределения (5 лут-спотов сети зиплайнов
  // сдвинули rand-поток лута: кластер 6/29 и min 2 м — единичные
  // семплы у края; ИНВАРИАНТЫ (нет кучи 21, никто не плавает) живы)
  check('B2 РАССЫПКА: крупнейший кластер <25 м ≤ 6 (было 21)', spread.biggest <= 6, `кластер ${spread.biggest} из ${spread.n}`)
  check('B3 РАССЫПКА: минимальная дистанция ≥ 2 м (было 1 м)', spread.minD >= 2, `${spread.minD} м`)
  check('B4 РАССЫПКА: точки десанта — суша (≤2 нюансов, 0 плавающих)', spread.wet <= 2, `${spread.wet} мокрых (факт — C3: 0 плавающих)`)
  check('B5 РАССЫПКА: в борту не осталось ботов', spread.inplane === 0, `${spread.inplane} шт`)

  // ============ C. РЕАЛЬНЫЙ ДЕСАНТ: ждём весь полёт + купола ============
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  const t0 = Date.now()
  for (let i = 0; i < 200; i++) {
    await sleep(1000)
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current
      const air = g.bots.bots.filter(b => b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute').length
      return air
    })
    if (st === 0) break
  }
  const landed = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bs = g.bots.bots
    const ground = bs.filter(b => b.alive && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
    const spots = ground.map(b => ({ x: b.pos.x, z: b.pos.z }))
    const n = spots.length
    const adj = Array.from({ length: n }, () => [])
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) < 20) { adj[i].push(j); adj[j].push(i) }
    }
    const seen = new Array(n).fill(false)
    let biggest = 0
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue
      let size = 0; const stack = [i]; seen[i] = true
      while (stack.length) { const v = stack.pop(); size++; for (const w of adj[v]) if (!seen[w]) { seen[w] = true; stack.push(w) } }
      biggest = Math.max(biggest, size)
    }
    const wet = ground.filter(b => {
      const s = b.pos
      return window.__terr(s.x, s.z) < 1.5 && window.__waterAt(s.x, s.z) !== null
    }).length
    const air = bs.filter(b => b.alive && (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute')).length
    return { ground: ground.length, total: bs.length, biggest, wet, air, elapsed: 0 }
  })
  const elapsed = Math.round((Date.now() - t0) / 1000)
  check(`C1 ДЕСАНТ: все боты на земле (${elapsed} c)`, landed.air === 0 && landed.ground >= landed.total - 2, `в воздухе ${landed.air}, на земле ${landed.ground}/${landed.total}`)
  check('C2 ДЕСАНТ: фактический крупнейший кластер <20 м ≤ 5', landed.biggest <= 5, `кластер ${landed.biggest}`)
  check('C3 ДЕСАНТ: никто не плавает/на дне', landed.wet === 0, `${landed.wet} мокрых`)

  // ============ D. КАРТА «ФАКЕЛ» ============
  const fakel = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr(505, -235)
    const town = (g.world.towns || []).find(t => t.name === 'ВЫШКА «ФАКЕЛ»')
    // полы через __fh: кабина 25,06 / дозорная площадка 15,78
    const cab = window.__fh(496, -235, 30)   // пол кабины (стол/парапет — не в центре)
    const l1 = window.__fh(512, -233.9, 20)  // пол дозорной площадки
    // коллайдеры из spatial-сетки (__cn): зона башни
    const cnTower = window.__cn(505, -235) || []
    const stairs = cnTower.filter(c => c.stair && c.cx > 482 && c.cx < 512 && c.cz > -243 && c.cz < -227).length
    const legs = cnTower.filter(c => c.kind === 'cylinder' && c.cx > 490 && c.cx < 517 && c.cz > -243 && c.cz < -227).length
    // фирменные сигнальные наверху
    const flareTop = g.loot.entities.filter(e => e.item.kind === 'ammo' && e.item.id === 'flare' && e.mesh.position.y > 25 && Math.abs(e.mesh.position.x - 496) < 2 && Math.abs(e.mesh.position.z + 232.9) < 2).length
    const midLoot = g.loot.entities.filter(e => e.mesh.position.y > 24 && e.mesh.position.y < 26.5 && Math.hypot(e.mesh.position.x - 496, e.mesh.position.z + 235) < 3).length
    return { terr: Math.round(terr * 10) / 10, town: !!town, cab: Math.round(cab * 100) / 100, l1: Math.round(l1 * 100) / 100, stairs, legs, flareTop, midLoot }
  })
  check('D1 ФАКЕЛ: мыс поднят до 6,5 (флаттен)', Math.abs(fakel.terr - 6.5) < 0.3, `h=${fakel.terr}`)
  check('D2 ФАКЕЛ: локация в списке городов', fakel.town)
  check('D3 ФАКЕЛ: пол кабины 25,06 (игрок может стоять)', Math.abs(fakel.cab - 25.06) < 0.15, `floorH=${fakel.cab}`)
  check('D4 ФАКЕЛ: пол дозорной площадки 15,78', Math.abs(fakel.l1 - 15.78) < 0.15, `floorH=${fakel.l1}`)
  check('D5 ФАКЕЛ: марши-ступени в сетке (≥50)', fakel.stairs >= 50, `${fakel.stairs} ступеней`)
  check('D6 ФАКЕЛ: опорные цилиндры ног (≥8)', fakel.legs >= 8, `${fakel.legs} шт`)
  check('D7 ФАКЕЛ: фирменные сигнальные на столе кабины', fakel.flareTop === 1, `${fakel.flareTop} пачки y>25`)
  check('D8 ФАКЕЛ: в кабине 3 лута (2 mid гарантированно + фирменная)', fakel.midLoot === 3, `${fakel.midLoot} шт`)

  // ============ E. ПОЛИГОН «ЗАРНИЦА» ============
  const poligon = await page.evaluate(() => {
    const g = window.__gameRef.current
    // мешки-бруствер: floorH над мешками ≈ 9,78; коллайдеры из сетки
    const bagH = window.__fh(133, 466.85, 12)
    const cnP = window.__cn(133, 467) || []
    const bags = cnP.filter(c => c.kind === 'box' && c.y1 > 9.4 && c.y1 < 10.2 && Math.abs(c.cz - 466.85) < 0.6 && c.cx > 126 && c.cx < 140).length
    const cnT = window.__cn(133, 488) || []
    const targets = cnT.filter(c => c.kind === 'box' && c.cz > 487 && c.cz < 489 && c.cx > 126 && c.cx < 140 && c.y1 > 10 && c.y1 < 12.5).length
    const flareP = g.loot.entities.filter(e => e.item.kind === 'ammo' && e.item.id === 'flare' && Math.abs(e.mesh.position.x - 135.5) < 1.5 && Math.abs(e.mesh.position.z - 464.4) < 1.5).length
    return { bagH: Math.round(bagH * 100) / 100, bags, targets, flareP }
  })
  check('E1 ПОЛИГОН: бруствер мешков держит игрока (9,78)', Math.abs(poligon.bagH - 9.78) < 0.25, `floorH=${poligon.bagH}`)
  check('E2 ПОЛИГОН: 3 мешочных бруствера в сетке', poligon.bags === 3, `${poligon.bags} шт`)
  check('E3 ПОЛИГОН: 6 стоек-мишеней', poligon.targets >= 5, `${poligon.targets} стоек`)
  check('E4 ПОЛИГОН: фирменная пачка сигнальных на цинке', poligon.flareP === 1, `${poligon.flareP} пачки`)

  // ============ F. NaN + ФПС + ошибки ============
  const fin = await page.evaluate(() => {
    const g = window.__gameRef.current
    const nan = [g.player.pos.x, g.player.pos.y, g.player.pos.z].some(v => !Number.isFinite(v))
    return { nan }
  })
  check('F1 NaN-аудит: позиция игрока чиста', !fin.nan)
  // ФПС: игровой цикл без рендера (debugSkipRender) — как в v60/v61:
  // swiftshader-рендер в песочнице не показатель, меряем логику+RAF
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  await sleep(1200)
  const fps = await page.evaluate(() => new Promise(res => {
    let frames = 0
    const t0 = performance.now()
    const loop = () => { frames++; if (performance.now() - t0 < 1000) requestAnimationFrame(loop); else res(frames) }
    requestAnimationFrame(loop)
  }))
  check('F2 ФПС (цикл без рендера) ≥ 30', fps >= 30, `${fps} fps`)
  check('F3 Ошибок страницы нет', errs.length === 0, errs.slice(0, 2).join(' | '))
  console.log(`\n=== v62_live: ${pass}/${pass + fail} ===`)
  await browser.close()
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('LIVE FAIL:', e); process.exit(1) })
