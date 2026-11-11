// v69_probe_tunnel.js — репорт «туннель у тюрьмы не могу войти из 2 сторон»:
// живая проба входа в подкоп ИТК-9 с обеих сторон + сквозной проход.
// A. ВХОД СО ДВОРА (север, шаг на юг по x=-64.5)
// B. ПРОХОД ПО ХОДУ до выходного колодца
// C. ВЫХОД наружу и обратный вход СО СТОРОНЫ ПОЛЯ (юг, шаг на север)
// D. floorHeight/groundHeight по оси шахт + __rcDbg протокол блокировок
const fs = require('fs')
const LOG = '/tmp/v69_tunnel.log'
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
  log(`match phase: ${await page.evaluate(() => window.__gameRef?.current?.phase)}`)

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100; p.grounded = true; p.vel.set(0, 0, 0)
    g.matchTime = 210
  })
  await sleep(1500)

  // ---------- D. сухие проверки пола по оси ----------
  const dry = await page.evaluate(() => {
    const T = { x: -64, inZ: 641.5, outZ: 688, tube0: 643.7, tube1: 685.8 }
    const fh = window.__fh
    return {
      yard: +fh(T.x, 637, 9).toFixed(2),          // двор: 9.0
      rimN: +fh(T.x, 639.15, 9).toFixed(2),        // северный борт: 9.15
      step0: +fh(T.x, 639.5, 9).toFixed(2),       // верхняя ступень: 9.0
      step5: +fh(T.x, 641.5, 6.25).toFixed(2),    // середина трапа
      mouth: +fh(T.x, 643.5, 3.6).toFixed(2),     // у устья: 3.5
      tube: +fh(T.x, 650, 3.1).toFixed(2),        // ход: 3.0
      outTop: +fh(T.x, 689.8, 9).toFixed(2),      // верхняя ступень выхода: 9.0
      outMouth: +fh(T.x, 686.2, 3.6).toFixed(2),  // у устья выхода: 3.5
      field: +fh(T.x, 695, 9).toFixed(2),         // поле: 9.0
      terrOut: +window.__terr(T.x, 695).toFixed(2),
    }
  })
  log('floorHeight ось: ' + JSON.stringify(dry))
  check('D1 двор 9.0', Math.abs(dry.yard - 9) < 0.3, dry.yard)
  check('D2 борт 9.15', Math.abs(dry.rimN - 9.15) < 0.2, dry.rimN)
  check('D3 верхняя ступень 9.0', Math.abs(dry.step0 - 9) < 0.25, dry.step0)
  check('D4 ход 3.0', Math.abs(dry.tube - 3) < 0.3, dry.tube)
  check('D5 верхняя ступень выхода 9.0', Math.abs(dry.outTop - 9) < 0.25, dry.outTop)

  // ---------- A. вход со двора: шаг на юг ----------
  // старт: двор восточнее шахты, z=640.5 (южнее корпуса камер), шаг ЗАПАД→
  // проще: старт ровно над устьем севера, идём на юг по лестнице
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-64.5, 9.0, 639.0); p.yaw = Math.PI; p.pitch = 0; p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
  })
  const traceA = []
  for (let t = 0; t < 90; t++) {
    await sleep(100)
    if (t % 5 === 0) {
      const s = await page.evaluate(() => {
        const p = window.__gameRef.current.player
        return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), st: p.state }
      })
      traceA.push(s)
    }
  }
  log('A trace: ' + JSON.stringify(traceA))
  const endA = traceA[traceA.length - 1]
  const minYA = Math.min(...traceA.map(s => s.y))
  check('A1 игрок спустился в шахту (y < 6.5)', minYA < 6.5, `minY=${minYA}`)
  check('A2 игрок в трубе хода (z > 644, y ≤ 3.6)', endA.z > 644 && endA.y < 3.8, JSON.stringify(endA))

  // ---------- B. сквозной проход на юг по ходу ----------
  const traceB = []
  for (let t = 0; t < 140; t++) {
    await sleep(100)
    if (t % 10 === 0) {
      const s = await page.evaluate(() => {
        const p = window.__gameRef.current.player
        return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), st: p.state }
      })
      traceB.push(s)
    }
  }
  log('B trace: ' + JSON.stringify(traceB))
  const endB = traceB[traceB.length - 1]
  // 5.5 м/с ≈ 55 см за 100мс такт... 42м хода при 5.5 м/с ≈ 8с; 14с хватит
  check('B1 прошёл ход до выходного колодца (z > 684)', endB.z > 684, JSON.stringify(endB))
  check('B2 поднялся наружу (y > 7.5) или стоит на трапе', endB.y > 7.5 || (endB.z > 684 && endB.y < 3.8), JSON.stringify(endB))

  await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })
  await sleep(400)

  // ---------- C. вход со стороны поля: шаг на север ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-64.5, 9.0, 696); p.yaw = 0; p.pitch = 0; p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
  })
  const traceC = []
  for (let t = 0; t < 110; t++) {
    await sleep(100)
    if (t % 5 === 0) {
      const s = await page.evaluate(() => {
        const p = window.__gameRef.current.player
        return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), st: p.state }
      })
      traceC.push(s)
    }
  }
  log('C trace: ' + JSON.stringify(traceC))
  const endC = traceC[traceC.length - 1]
  const minYC = Math.min(...traceC.map(s => s.y))
  check('C1 игрок спустился в колодец (y < 6.5)', minYC < 6.5, `minY=${minYC}`)
  check('C2 игрок в трубе хода (z < 684, y ≤ 3.6)', endC.z < 684 && endC.y < 3.8, JSON.stringify(endC))

  // ---------- E. протокол коллайдеров: что реально толкает ----------
  const rcdbg = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const out = []
    // пробуем продвинуться на юг в трубе на 1 м и смотрим, кто толкает
    const before = { x: p.pos.x, y: p.pos.y, z: p.pos.z }
    const probe = { ...before }
    g.player.pos.z += 1.0
    const r = window.__rc2(g.player.pos, 0.4, 1.8, g.player.pos.y)
    const dbg = (window).__rcDbg || []
    const pushers = r ? dbg.map(c => `box@(${c.cx.toFixed(1)},${c.cz.toFixed(1)}) y${c.y0.toFixed(1)}..${c.y1.toFixed(1)} hx${c.hx} hz${c.hz}`) : []
    return { hit: r ? r.hit : false, groundY: r ? +r.groundY.toFixed(2) : null, pushers, pos: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) } }
  })
  log('E rcdbg: ' + JSON.stringify(rcdbg))

  const health = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { hp: g.player.hp, phase: g.phase }
  })
  log('health: ' + JSON.stringify(health))
  check('E1 ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join('; '))

  log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
