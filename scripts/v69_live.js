// v69_live.js — живой тест v69 «ПОБЕГ/ВХОД» (репорт «туннель у
// тюрьмы не могу войти из 2 сторон»):
//  A. ВХОД СО ДВОРА: шаг на юг по x=-64.3 → шахта → ход → колодец
//     → ПОДЪЁМ наружу в поле (y→9) — СКВОЗНОЙ проход юг
//  B. ВХОД С ПОЛЯ: шаг на север → колодец → ход → шахта → двор
//  C. floorHeight по оси: низ трапа = 3.0 (пол хода) у обеих шахт
//  D. ЗИПЛАЙН L6 «ПОБЕГ»: boardable из кабины ЮВ вышки → поездка
//     51 м до поля у ПОДКОПА, высадка у столбов, vMax, ранняя
//     высадка [F] — назад в кабину
//  E. РЕГРЕССИЯ: лут схрона (арбалет), NaN/ошибки/FPS
const fs = require('fs')
const LOG = '/tmp/v69_live.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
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
  check('матч стартовал', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100; p.grounded = true; p.vel.set(0, 0, 0)
    g.matchTime = 210
  })
  await sleep(1500)

  // ---------- C. сухая ось floorHeight ----------
  const dry = await page.evaluate(() => {
    const fh = window.__fh
    return {
      inBot: +fh(-64, 643.5, 3.0).toFixed(2),   // низ трапа входа (i=10, z 643.5) = 3.0
      inTop: +fh(-64, 639.5, 9.0).toFixed(2),   // верх = 9.0
      tube: +fh(-64, 650, 3.1).toFixed(2),       // ход 3.0
      outBot: +fh(-64, 686.0, 3.0).toFixed(2),   // низ трапа выхода = 3.0
      outTop: +fh(-64, 689.9, 9.0).toFixed(2),   // верх = 9.0
      mouthIn: +fh(-64, 643.9, 3.0).toFixed(2),  // под перемычкой = 3.0
      mouthOut: +fh(-64, 685.7, 3.0).toFixed(2),
    }
  })
  log('C ось: ' + JSON.stringify(dry))
  check('C1 низ трапа ВХОДА на полу хода (3.0)', Math.abs(dry.inBot - 3) < 0.25, dry.inBot)
  check('C2 низ трапа ВЫХОДА на полу хода (3.0)', Math.abs(dry.outBot - 3) < 0.25, dry.outBot)
  check('C3 под перемычками обоих устьев — пол 3.0 (проход!)',
    Math.abs(dry.mouthIn - 3) < 0.3 && Math.abs(dry.mouthOut - 3) < 0.3, `${dry.mouthIn}/${dry.mouthOut}`)

  // ---------- A. СКВОЗНОЙ ПРОХОД: двор → поле ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-64.3, 9.15, 639.0); p.yaw = Math.PI; p.pitch = 0; p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
  })
  const traceA = []
  let outA = null
  for (let t = 0; t < 420; t++) {
    await sleep(100)
    const s = await page.evaluate(() => {
      const p = window.__gameRef.current.player
      if (p.hp < 100) p.hp = 100
      if (p.state === 'dead') { p.state = 'ground'; p.hp = 100 }
      return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), st: p.state }
    })
    if (t % 6 === 0) traceA.push(s)
    if (s.z > 690.5 && s.y > 8.8) { outA = s; break }
  }
  log('A trace: ' + JSON.stringify(traceA))
  const endA = outA ?? traceA[traceA.length - 1]
  const minYA = Math.min(...traceA.map(s => s.y))
  check('A1 со двора: спустился до пола хода (y ≤ 3.1)', minYA <= 3.1, `minY=${minYA}`)
  check('A2 со двора: СКВОЗНОЙ проход — вышел в поле (z>690, y>8.8)',
    endA.z > 690 && endA.y > 8.8, JSON.stringify(endA))
  check('A3 маршрут не выкинуло (x держится коридора ±1.5)', Math.abs(endA.x + 64.3) < 1.5, `x=${endA.x}`)

  await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })
  await sleep(300)

  // ---------- B. СКВОЗНОЙ ПРОХОД: поле → двор ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-64.3, 9.0, 697.5); p.yaw = 0; p.pitch = 0; p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
  })
  const traceB = []
  let outB = null
  for (let t = 0; t < 420; t++) {
    await sleep(100)
    const s = await page.evaluate(() => {
      const p = window.__gameRef.current.player
      if (p.hp < 100) p.hp = 100
      if (p.state === 'dead') { p.state = 'ground'; p.hp = 100 }
      return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), st: p.state }
    })
    if (t % 6 === 0) traceB.push(s)
    if (s.z < 639.4 && s.y > 8.8) { outB = s; break }
  }
  log('B trace: ' + JSON.stringify(traceB))
  const endB = outB ?? traceB[traceB.length - 1]
  const minYB = Math.min(...traceB.map(s => s.y))
  check('B1 с поля: спустился до пола хода (y ≤ 3.1)', minYB <= 3.1, `minY=${minYB}`)
  // ВЫХОД: настил двора у «мёртвой зоны» ЗА корпусом камер
  // (стена блока в 0.6 м к северу — дальшЕ некуда ЭТО ДИЗАЙН v34:
  // вход-шахта во дворе за корпусом; зона з 638.5..639.3)
  check('B2 с поля: СКВОЗНОЙ проход — вышел на настил двора (z<639.5, y>8.8)',
    endB.z < 639.5 && endB.y > 8.8, JSON.stringify(endB))

  await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })
  await sleep(300)

  // ---------- D. ЗИПЛАЙН L6 «ПОБЕГ» (старт — ЮЗ УГОЛ кабины,
  // вне зоны турели «УТЁС» r 1.75: у середины парапета F = пулемёт) ----------
  const ride = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-33.5, 16.9, 643.1); p.yaw = Math.PI; p.pitch = 0
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    p.hp = 100; p.driving = false; p.chutePhase = 'none'
    g.update()
    const idx = g.zipline.boardable(p.pos)
    const msg = String(g.interact())
    const name = g.zipline.riding ? g.zipline.lineName : ''
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let vMax = 0, minClr = 99, midY = 0
    for (let f = 0; f < 400 && g.zipline.riding; f++) {
      g.update()
      vMax = Math.max(vMax, g.zipline.speed)
      if (f === 30) midY = p.pos.y
      const t = g.zipline.progress
      if (f % 10 === 0 && t > 0.02 && t < 0.95) {
        const cy = 18.0 + (11.4 - 18.0) * t - 1.5 * Math.sin(Math.PI * t)
        minClr = Math.min(minClr, cy - window.__terr(p.pos.x, p.pos.z))
      }
    }
    g.clock.getDelta = orig
    return { idx, msg: msg.slice(0, 60), name, vMax: +vMax.toFixed(1), minClr: +minClr.toFixed(1), midY: +midY.toFixed(1),
      riding: g.zipline.riding, st: p.state, x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(1), z: +p.pos.z.toFixed(1) }
  })
  log('D ride: ' + JSON.stringify(ride))
  const dFin = Math.hypot(ride.x + 57.5, ride.z - 688)
  check('D1 boardable у анкера ЮВ вышки = индекс 5 (ПОБЕГ)', ride.idx === 5, `idx=${ride.idx}, msg="${ride.msg}"`)
  check('D2 поездка до финиша сама: state ground, не riding', !ride.riding && ride.st === 'ground', `y=${ride.y}`)
  check('D3 высадка у приёмных столбов ≤4.5 м', dFin <= 4.5, `${dFin.toFixed(1)} м от (-57.5,688)`)
  check('D4 разгон vMax ≥ 6', ride.vMax >= 6, `vMax=${ride.vMax}`)
  check('D5 клиренс в езде ≥1.5 м (по сэмплам)', ride.minClr >= 1.5, `min ${ride.minClr}`)

  // ранняя высадка: board → F сразу → назад в кабину
  const early = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-33.5, 16.9, 643.1); p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    g.update()
    const boardMsg = String(g.interact())   // зацепились
    const msg = String(g.zipline.exit(p))   // сразу [F]
    return { boardMsg: boardMsg.slice(0, 30), msg: msg.slice(0, 40), riding: g.zipline.riding, x: +p.pos.x.toFixed(1), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(1), st: p.state }
  })
  log('D early: ' + JSON.stringify(early))
  check('D6 ранний сход [F] — назад в кабину вышки (y≈16.9, z≈643)',
    /ПОЕХАЛИ|ТРОС/.test(early.boardMsg) && !early.riding && early.st === 'ground'
    && Math.abs(early.y - 16.86) < 0.35 && early.z > 641.5 && early.z < 644,
    JSON.stringify(early))

  // ---------- E. РЕГРЕССИЯ ----------
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = (e, r) => Math.hypot(e.pos.x + 64, e.pos.z - 688) < r
    const cw = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, 8))
    const pnv = g.loot.entities.find(x => x.item.kind === 'pnv' && near(x, 8))
    const nan = [g.player.pos.x, g.player.pos.y, g.player.pos.z].some(v => Number.isNaN(v))
    let frames = 0, t0 = performance.now()
    const g2 = g
    return new Promise(res => {
      const loop = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(loop); else res({ cw: !!cw, pnv: !!pnv, nan }) }
      loop()
    })
  })
  log('E reg: ' + JSON.stringify(reg))
  check('E1 лут схрона жив: арбалет + ПНВ у колодца', reg.cw && reg.pnv, JSON.stringify({ cw: reg.cw, pnv: reg.pnv }))
  check('E2 NaN нет', !reg.nan)
  check('E3 ошибок страницы нет', errors.length === 0, errors.slice(0, 2).join('; '))

  log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
