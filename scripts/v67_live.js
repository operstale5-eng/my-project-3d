// v67_live.js — живой тест v67 «СЕТЬ»: ЗИПЛАЙН-СЕТЬ ИЗ 5 ТРОСОВ.
//  A. СЕТЬ: boardable у каждого анкера возвращает свой индекс
//  B. ПОЕЗДКА ВСЕХ 5 ЛИНИЙ до финиша (автосход t≥0.998):
//     state=ground у приёмных столбов, руль не залип, vMax
//  C. ПРЫЖОК с «МАГИСТРАЛИ» над заливом (t≈0.5, вода под ногами,
//     freefall + купол)
//  D. РАННЯЯ ВЫСАДКА backD: борт «ФАКЕЛА», F сразу — обратно в
//     кабину (не падение 19 м)
//  E. HUD: панель с ИМЕНЕМ линии в DOM
//  F. ХАБ МЕТЕО: у анкера «ВЁСНА» boardable = 1 (ближайший)
//  G. Регрессии: NaN-чистка, ошибки страницы, FPS ≥ 30
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = 'download/v67'
fs.mkdirSync(DIR, { recursive: true })

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, console.log(`✓ ${n}${e ? ' — ' + e : ''}`)) : (fail++, console.log(`✗ FAIL ${n}${e ? ' — ' + e : ''}`))
}

// анкеры/финиши (зеркало ZIPLINES world.ts; v69: +ПОБЕГ)
const ZIP = [
  { name: 'СТРЕЛА', ax: -252.1, ay: 33.25, az: -283.7, bx: -152, by: 17.7, bz: -188 },
  { name: 'ВЁСНА', ax: -255.2, ay: 33.25, az: -283.2, bx: -306, by: 24.1, bz: -190 },
  { name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 102.3, az: 421.4, bx: 384, by: 13.2, bz: 42 },
  { name: 'ФАКЕЛ', ax: 498.4, ay: 26.7, az: -235.2, bx: 555, by: 13.7, bz: -130 },
  { name: 'СЕВЕР', ax: 36.7, ay: 41.2, az: -548, bx: -185, by: 13.7, bz: -575 },
  { name: 'ПОБЕГ', ax: -33.8, ay: 18.0, az: 643.5, bx: -57.5, by: 11.4, bz: 688 },
]

// где стоит игрок для зацепа (палуба/кабина/крыша/кольцо)
const STAND = [
  { x: -254 + 1.55, y: 32.5 + 0.02, z: -285.5 + 1.55 },   // кольцо башни, у анкера СТРЕЛЫ
  { x: -255.2, y: 32.5 + 0.02, z: -284.2 },                // кольцо башни, у анкера ВЁСНЫ
  { x: 487.3, y: 100.5 + 0.02, z: 422.6 },                 // крыша ВЫСОТКИ у мачты
  { x: 497.2, y: 25.06 + 0.02, z: -235.0 },                // пол кабины ФАКЕЛА
  { x: 38.6, y: 39.4 + 0.02, z: -548.8 },                  // кольцо Т3 ВЕТРОПАРКА
  { x: -33.4, y: 16.88, z: 643.2 },                        // v69: ЮЗ угол кабины ЮВ вышки ТЮРЬМЫ
]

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
    p.pos.set(0, window.__terr(0, 0) + 2, 0)
    g.matchTime = 210
  })
  await sleep(2500)

  // ============ A/B. ПОЕЗДКА ВСЕХ 6 ЛИНИЙ (v69: +ПОБЕГ) ============
  const results = []
  for (let i = 0; i < ZIP.length; i++) {
    const r = await page.evaluate((i) => {
      const g = window.__gameRef.current
      const p = g.player
      const Z = [
        { ax: -252.1, ay: 33.25, az: -283.7, bx: -152, by: 17.7, bz: -188 },
        { ax: -255.2, ay: 33.25, az: -283.2, bx: -306, by: 24.1, bz: -190 },
        { ax: 488.3, ay: 102.3, az: 421.4, bx: 384, by: 13.2, bz: 42 },
        { ax: 498.4, ay: 26.7, az: -235.2, bx: 555, by: 13.7, bz: -130 },
        { ax: 36.7, ay: 41.2, az: -548, bx: -185, by: 13.7, bz: -575 },
        { ax: -33.8, ay: 18.0, az: 643.5, bx: -57.5, by: 11.4, bz: 688 },
      ][i]
      const S = [
        { x: -252.45, y: 32.52, z: -283.95 },
        { x: -255.2, y: 32.52, z: -284.2 },
        { x: 487.3, y: 100.52, z: 422.6 },
        { x: 497.2, y: 25.08, z: -235.0 },
        { x: 38.6, y: 39.42, z: -548.8 },
        { x: -33.4, y: 16.88, z: 643.2 },
      ][i]
      // ставим игрока у анкера
      p.pos.set(S.x, S.y, S.z)
      p.vel.set(0, 0, 0); p.grounded = true
      p.state = 'ground'; p.driving = false; p.hp = 100
      p.chutePhase = 'none'
      g.update()
      const idx = g.zipline.boardable(p.pos)
      const msg = g.interact()
      const riding = g.zipline.riding
      const lineName = riding ? g.zipline.lineName : ''
      // едем до финиша (dt 0.05)
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let vMax = 0, midT = 0, midY = 0, minClr = 99
      const L = Math.hypot(Z.bx - Z.ax, Z.bz - Z.az)
      for (let f = 0; f < 900 && g.zipline.riding; f++) {
        g.update()
        vMax = Math.max(vMax, g.zipline.speed)
        if (f === 60) { midT = g.zipline.progress; midY = p.pos.y }
        if (f % 20 === 0 && g.zipline.progress > 0.02 && g.zipline.progress < 0.95) {
          const t = g.zipline.progress
          const cy = Z.ay + (Z.by - Z.ay) * t - (i === 2 ? 3.5 : i === 4 ? 2.2 : i === 3 ? 1.6 : i === 5 ? 1.5 : 1.4) * Math.sin(Math.PI * t)
          minClr = Math.min(minClr, cy - window.__terr(p.pos.x, p.pos.z))
        }
      }
      g.clock.getDelta = orig
      const done = { idx, msg: String(msg).slice(0, 70), riding, lineName, vMax, midT, midY, minClr,
        endRiding: g.zipline.riding, state: p.state, x: p.pos.x, y: p.pos.y, z: p.pos.z, driving: p.driving, L }
      return done
    }, i)
    const dFin = Math.hypot(r.x - ZIP[i].bx, r.z - ZIP[i].bz)
    check(`A${i + 1} «${ZIP[i].name}»: boardable у анкера = ${i}`, r.idx === i, `idx=${r.idx}, msg="${r.msg}"`)
    check(`B${i + 1} «${ZIP[i].name}»: поездка до финиша сама, state=ground`, r.endRiding === false && r.state === 'ground',
      `vMax=${r.vMax.toFixed(1)} м/с, высадка y=${r.y.toFixed(1)}`)
    check(`C${i + 1} «${ZIP[i].name}»: высадка у приёмных столбов ≤4.5 м`, dFin <= 4.5, `${dFin.toFixed(1)} м от (${ZIP[i].bx},${ZIP[i].bz})`)
    check(`D${i + 1} «${ZIP[i].name}»: разгон vMax ≥ 8, руль чист`, r.vMax >= 8 && r.driving === false, `vMax=${r.vMax.toFixed(1)}`)
    check(`E${i + 1} «${ZIP[i].name}»: клиренс над рельефом в езде ≥1.5 м`, r.minClr >= 1.5, `min ${r.minClr.toFixed(1)} м (по samples)`)
    results.push(r)
  }

  // ============ C. ПРЫЖОК с «МАГИСТРАЛИ» над заливом ============
  const jump = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // крыша ВЫСОТКИ → зацеп
    p.pos.set(487.3, 100.52, 422.6)
    p.vel.set(0, 0, 0); p.grounded = true; p.state = 'ground'
    p.driving = false; p.hp = 100; p.chutePhase = 'none'
    g.update()
    g.interact()
    // v67-багфикс «СПИНА К ПОЕЗДКЕ»: лицо ПО ходу (dot→B > 0.9)
    const ld0 = p.lookDir()
    const dxB = 384 - p.pos.x, dzB = 42 - p.pos.z
    const faceDot = (ld0.x * dxB + ld0.z * dzB) / Math.hypot(dxB, dzB)
    const label0 = g.interactLabel()
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    // едем до середины залива (t ~ 0.6)
    let terrAtJump = 0, jumpY = 0, ff = null
    for (let f = 0; f < 900 && g.zipline.riding; f++) {
      g.update()
      if (g.zipline.progress >= 0.6) {
        terrAtJump = window.__terr(p.pos.x, p.pos.z)
        jumpY = p.pos.y
        const msg = g.zipline.exit(p)
        ff = { msg: String(msg).slice(0, 50), state: p.state, ffvx: p.ffVel.x, ffvz: p.ffVel.z }
        break
      }
    }
    // падаем до купола/земли
    let chute = '', landed = ''
    for (let f = 0; f < 400; f++) {
      g.update()
      if (p.chutePhase === 'chute' && !chute) chute = `купол на y=${p.pos.y.toFixed(1)} (AGL ${(p.pos.y - window.__terr(p.pos.x, p.pos.z)).toFixed(0)})`
      if (p.state === 'ground') { landed = `земля y=${p.pos.y.toFixed(1)}`; break }
    }
    g.clock.getDelta = orig
    p.hp = 100
    return { terrAtJump, jumpY, ff, chute, landed, state: p.state, faceDot, label0 }
  })
  check('F0 «СПИНА К ПОЕЗДКЕ» → ЛИЦО ПО ХОДУ (v67-багфикс)', jump.faceDot > 0.9, `dot=${jump.faceDot.toFixed(2)}`)
  check('F0б подпись в езде: «ПО «ИМЯ»: F — СПРЫГНУТЬ» (не «ВЫЙТИ ИЗ МАШИНЫ»)',
    jump.label0.includes('СПРЫГНУТЬ') && jump.label0.includes('МАГИСТРАЛЬ') && !jump.label0.includes('МАШИН'), jump.label0)
  check('F1 прыжок с МАГИСТРАЛИ на t=0.6: над водой (рельеф ≤ 0)', jump.terrAtJump <= 0.05, `рельеф=${jump.terrAtJump.toFixed(1)}`)
  check('F2 высота в прыжке ≥ 25 м, freefall с инерцией', jump.jumpY >= 25 && jump.ff.state === 'freefall'
    && Math.hypot(jump.ff.ffvx, jump.ff.ffvz) > 3, `y=${jump.jumpY.toFixed(1)}, ffv=${Math.hypot(jump.ff.ffvx, jump.ff.ffvz).toFixed(1)} м/с, "${jump.ff.msg}"`)
  check('F3 купол раскрылся / приземление мягкое', !!jump.chute || jump.state === 'ground', jump.chute || jump.landed)

  // ============ D. РАННЯЯ ВЫСАДКА (backD) на «ФАКЕЛЕ» ============
  const back = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(497.2, 25.08, -235.0)
    p.vel.set(0, 0, 0); p.grounded = true; p.state = 'ground'
    p.driving = false; p.hp = 100; p.chutePhase = 'none'
    g.update()
    g.interact()
    const was = g.zipline.riding
    const t0 = g.zipline.progress
    const msg = g.zipline.exit(p)   // сразу: t < 0.04 → ранний сход
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let yAfter = p.pos.y, stateAfter = p.state
    for (let f = 0; f < 8; f++) { g.update(); yAfter = p.pos.y; stateAfter = p.state }
    g.clock.getDelta = orig
    p.hp = 100
    return { was, t0, msg: String(msg).slice(0, 40), yAfter, stateAfter, riding: g.zipline.riding }
  })
  check('G1 ранняя высадка «ФАКЕЛ»: F сразу = сход в кабину (не в полёт)',
    back.was === true && back.riding === false && back.stateAfter === 'ground' && back.yAfter > 24 && back.yAfter < 27,
    `t=${back.t0.toFixed(3)}, "${back.msg}", y после=${back.yAfter.toFixed(2)} (пол кабины 25.06)`)

  // ============ E. HUD: панель с именем линии ============
  const dom = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(38.6, 39.42, -548.8)
    p.vel.set(0, 0, 0); p.grounded = true; p.state = 'ground'
    p.driving = false; p.chutePhase = 'none'; p.hp = 100
    g.update()
    g.interact()
    // HUD-троттлинг 0.1 с: прогоняем 3 кадра с dt 0.06, чтобы
    // hudTimer сработал и панель ушла в React ДО чтения DOM
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.06
    g.debugSkipRender = false
    for (let i = 0; i < 3; i++) g.update()
    g.clock.getDelta = orig
    return { riding: g.zipline.riding, name: g.zipline.lineName }
  })
  await sleep(800)
  const dom2 = await page.evaluate(() => document.body.innerText)
  check('H1 HUD в DOM: панель «ТРОС «СЕВЕР»»', dom.riding === true && dom.name === 'СЕВЕР'
    && dom2.includes('ТРОС «СЕВЕР»') && dom2.includes('ПО ЛЕТУ'), `lineName=${dom.name}`)
  // спрыгиваем (чистота для последующих проверок)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zipline.exit(g.player)
    g.player.hp = 100
    g.debugSkipRender = true
  })

  // ============ F. ХАБ МЕТЕО: ближайший из 2 анкеров ============
  const hub = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-255.2, 32.52, -283.4)   // ближе к анкеру «ВЁСНА»
    p.state = 'ground'; p.vel.set(0, 0, 0)
    g.update()
    const nearVesna = g.zipline.boardable(p.pos)
    p.pos.set(-252.1, 32.52, -283.7)   // ближе к анкеру «СТРЕЛА»
    g.update()
    const nearStrela = g.zipline.boardable(p.pos)
    p.pos.set(-254.0, 32.52, -283.4)   // строго между — на 0.7 м ближе к ВЁСНЕ
    g.update()
    const mid = g.zipline.boardable(p.pos)
    return { nearVesna, nearStrela, mid }
  })
  check('I1 ХАБ МЕТЕО: у анкера ВЁСНА → линия 1, у СТРЕЛЫ → 0',
    hub.nearVesna === 1 && hub.nearStrela === 0, JSON.stringify(hub))
  check('I2 ХАБ МЕТЕО: между анкерами — БЛИЖАЙШИЙ (не «первый попавшийся»)',
    hub.mid === 1, `mid=${hub.mid}`)

  // ============ G. Регрессии ============
  const nan = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const bad = []
    for (const key of ['pos', 'vel', 'ffVel']) {
      const v = p[key]
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) bad.push(key)
    }
    if (!Number.isFinite(p.hp)) bad.push('hp')
    if (!Number.isFinite(g.zipline.speed)) bad.push('zipline.speed')
    return bad
  })
  check('J1 NaN-чистка (позиция/скорости/hp/zipline)', nan.length === 0, nan.join(','))
  const fps = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true   // как v66: цикл БЕЗ рендера — логика
    let frames = 0
    return new Promise(res => {
      const t0 = performance.now()
      const tick = () => { frames++; if (performance.now() - t0 >= 2000) res(frames / 2); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
  })
  check('J2 FPS ≥ 30 (цикл без рендера, 6 тросов/анкеры/лут)', fps >= 30, `${fps.toFixed(0)} fps`)
  check('J3 ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  console.log(`\n=== v67_live: ${pass}/${pass + fail} ===`)
  if (fail > 0) process.exit(1)
}
main().catch(e => { console.error(e); process.exit(1) })
