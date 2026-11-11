// v71_live.js — живой тест v71 «КОНТУР» (аудит + новая локация):
//  A. ПЛОЩАДКА: floorHeight проулка/углов = 6.2, ПРОУЛОК ЧИСТ (сетка),
//     сухо (вне бленд-кольца карьера — центр (−614,−110))
//  B. ОТКРЫТЫЙ БОКС: заход внутрь (проулок → бокс A1), пол 6.2
//  C. ЗАКРЫТЫЙ БОКС: ворота держат
//  D. ЛУТ: гарантированный военный схрон B3 + аптечка караулки
//  E. ТРАНСПОРТ: мото «ВЕПРЬ» + багги «ШИЛО» в проулке, посадка [F]
//  F. КАРАУЛКА: дверь [F] на восточной стене
//  G. ЭСТАКАДА: пол 6.76 = gy+0.56 (заход шагом)
//  H. РЕГРЕССИЯ: NaN/ошибки нет, ГСК в towns (32-я локация)
const fs = require('fs')
const LOG = '/tmp/v71_live.log'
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
    p.hp = 100; p.state = 'ground'; p.grounded = true; p.vel.set(0, 0, 0)
    p.chutePhase = 'none'
  })
  await sleep(1200)

  // ---------- A. площадка ----------
  const area = await page.evaluate(() => {
    const fh = window.__fh
    const towns = window.__gameRef.current.world.towns
    const gk = towns.find(t => t.kind === 'garages')
    // сетка проулка (между фонарями/машинами) + углы площадки
    const street = [fh(-624, -110, 20), fh(-616, -110, 20), fh(-610, -110, 20), fh(-604, -110, 20)].map(v => +v.toFixed(2))
    return {
      street,
      nw: +fh(-636, -125, 20).toFixed(2),
      se: +fh(-600, -97, 20).toFixed(2),
      center: +fh(-614, -110, 20).toFixed(2),
      hasTown: !!gk, townName: gk?.name ?? '', towns: towns.length,
    }
  })
  log('A area: ' + JSON.stringify(area))
  check('A1 ГСК в world.towns (боты получают дроп-точку)', area.hasTown, area.townName)
  check('A2 флаттен: центр/проулок 6.2 (±0.3)', area.street.every(v => Math.abs(v - 6.2) < 0.3) && Math.abs(area.center - 6.2) < 0.3,
    `${area.street.join('/')} c=${area.center}`)
  check('A3 углы площадки ~6.2 (±0.9, без кольца карьера)',
    Math.abs(area.nw - 6.2) < 0.9 && Math.abs(area.se - 6.2) < 0.9, `NW ${area.nw} / SE ${area.se}`)

  // ---------- B. заход в открытый бокс A1 (x -621.2, ворота юг z -116.1) ----------
  const enter = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-621.2, 6.35, -114.5); p.yaw = 0; p.pitch = 0   // yaw 0 = север (-z)
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const trace = []
    for (let i = 0; i < 120; i++) {
      g.update()
      if (i % 10 === 0) trace.push(+p.pos.z.toFixed(1))
    }
    g.clock.getDelta = orig
    p.keys['KeyW'] = false
    return { end: { z: +p.pos.z.toFixed(1), y: +p.pos.y.toFixed(2), x: +p.pos.x.toFixed(1) }, trace: trace.join(',') }
  })
  log('B enter: ' + JSON.stringify(enter))
  check('B1 вошёл в бокс A1 (z < -117 — за линией ворот)', enter.end.z < -117, JSON.stringify(enter.end))
  check('B2 пол бокса 6.2 (флаттен, не провалился)', Math.abs(enter.end.y - 6.2) < 0.4 && enter.end.y > 5.5, `y=${enter.end.y}`)

  // ---------- C. закрытый бокс держит (A3: x -614) ----------
  const closed = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-614, 6.35, -114.5); p.yaw = 0; p.pitch = 0
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    p.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 80; i++) g.update()
    g.clock.getDelta = orig
    p.keys['KeyW'] = false
    return { z: +p.pos.z.toFixed(1), y: +p.pos.y.toFixed(2) }
  })
  log('C closed: ' + JSON.stringify(closed))
  check('C1 закрытые ворота держат: не прошёл за -116.8', closed.z > -116.8, `z=${closed.z}`)
  check('C2 у ворот пол 6.2', closed.y > 5.8 && closed.y < 7.0, `y=${closed.y}`)

  // ---------- D. лут ----------
  const loot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = (x, z, r) => g.loot.entities.filter(l => Math.hypot(l.pos.x - x, l.pos.z - z) < r)
    const b3 = near(-614, -101.5, 4).map(l => l.tier + ':' + l.item.kind)
    const hut = near(-635.5, -121.5, 4).map(l => l.tier + ':' + l.item.id)
    const bench = near(-599.2, -114.6, 3).map(l => l.tier + ':' + l.item.kind)
    const ramp = near(-601.5, -110, 3).map(l => l.tier + ':' + l.item.kind)
    return { b3, hut, bench, ramp }
  })
  log('D loot: ' + JSON.stringify(loot))
  check('D1 схрон B3: военный гарантированный', loot.b3.some(k => k.startsWith('military')), loot.b3.join(','))
  check('D2 караулка: аптечка (firstaid)', loot.hut.some(k => k.includes('firstaid')), loot.hut.join(','))
  check('D3 верстак: common-лут', loot.bench.some(k => k.startsWith('common')), loot.bench.join(','))
  check('D4 эстакада: mid-лут', loot.ramp.some(k => k.startsWith('mid')), loot.ramp.join(','))

  // ---------- E. транспорт ----------
  const veh = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles
    const all = v.list ? v.list() : (v.vehicles ?? [])
    const near = all.filter(x => Math.hypot(x.pos.x + 614, x.pos.z + 110) < 12).map(x => x.kind)
    const p = g.player
    const moto = all.find(x => x.kind === 'moto' && Math.hypot(x.pos.x + 620, x.pos.z + 109) < 5)
    let drove = false
    if (moto) {
      p.pos.set(moto.pos.x + 1.2, moto.pos.y + 1.2, moto.pos.z)
      p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
      p.driving = false
      g.update()
      g.interact()
      drove = !!p.driving
      if (drove) g.interact()   // спешиться
    }
    return { near, moto: !!moto, drove }
  })
  log('E veh: ' + JSON.stringify(veh))
  check('E1 транспорт в проулке: мото + багги', veh.near.includes('moto') && veh.near.includes('buggy'), veh.near.join(','))
  check('E2 посадка [F] на мото работает (driving)', veh.moto && veh.drove, `drove=${veh.drove}`)

  // ---------- F. караулка: дверь [F] (восточная стена x -633.7) ----------
  const door = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(-632.2, 6.45, -121.5); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.driving = false
    g.update()
    return { label: String(g.interactLabel()) }
  })
  log('F door: ' + JSON.stringify(door))
  check('F1 у караулки подсказка двери (ОТКРЫТЬ/ЗАКРЫТЬ ДВЕРЬ)', /ДВЕРЬ/.test(door.label), `"${door.label}"`)

  // ---------- G. эстакада ----------
  const ramp = await page.evaluate(() => ({
    h: +window.__fh(-601.5, -110, 20).toFixed(2),
    bench: +window.__fh(-599.2, -114.6, 20).toFixed(2),
  }))
  log('G ramp: ' + JSON.stringify(ramp))
  check('G1 эстакада: пол gy+0.56 (заход ШАГОМ ≤0.8)', Math.abs(ramp.h - 6.76) < 0.2, `${ramp.h}`)
  check('G2 верстак стоячий (пол ~gy+0.98)', Math.abs(ramp.bench - 7.18) < 0.25, `${ramp.bench}`)

  // ---------- H. регрессия ----------
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { nan: [g.player.pos.x, g.player.pos.y, g.player.pos.z].some(v => Number.isNaN(v)) }
  })
  log('H reg: ' + JSON.stringify(reg))
  check('H1 NaN нет', !reg.nan)
  check('H2 локаций 32 (ГСК — 32-я, было 31)', area.towns === 32, `${area.towns}`)
  check('H3 ошибок страницы нет', errors.length === 0, errors.slice(0, 2).join('; '))

  log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
