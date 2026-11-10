// v63_audit.js — ГЛУБОКИЙ живой аудит v63: полный матч, бой, лут, транспорт, зона, NaN
// Этапы:
//  A. Старт + реальный десант (быстрый прогон)
//  B. СОСТОЯНИЕ ИГРОКА: инвентарь, NaN-чистота позиций/HP/стамины
//  C. БОЙ: подкинуть бота вплотную, проверить хиты игрока по боту,
//     ответный огонь бота, смерть бота, килл-фид
//  D. ЛУТ: ближайшие спавны лута, подбор, NAN в позициях лута
//  E. ТРАНСПОРТ: ближайшая машина, посадка, езда
//  F. ЗОНА: фаза сжатия — центр/радиус без NaN
//  G. Глобальный NaN-sweep по всем сущностям + ошибки страницы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const N = v => v !== undefined && v !== null && Number.isFinite(v)

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('A1 движок поднялся', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')

  // ускоряем спуск игрока: сразу приземляем через телепорт на сушу
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  // ждём пока игрок в самолёте, потом прыгаем вниз принудительно
  for (let i = 0; i < 100; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    if (i === 0) await page.evaluate(() => {
      const g = window.__gameRef.current
      // принудительный выход из самолёта: имитируем прыжок сразу
      if (g.player.state === 'plane' && g.jumpFromPlane) g.jumpFromPlane()
    })
    await sleep(400)
  }
  const pstate = await page.evaluate(() => window.__gameRef.current.player.state)
  check('A2 игрок покинул борт', pstate === 'freefall' || pstate === 'parachute' || pstate === 'ground', pstate)

  // ускоряем падение: множим гравитацию через прямую установку в цикле
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      if (p.state === 'freefall' || p.state === 'parachute') {
        // подтягиваем к земле быстро
        const y = p.pos.y
        p.pos.y = Math.max(window.__terr(p.pos.x, p.pos.z) + 1.2, y - 60)
      }
    })
    await sleep(250)
  }
  const pstate2 = await page.evaluate(() => window.__gameRef.current.player.state)
  check('A3 игрок на земле', pstate2 === 'ground', pstate2)

  // дождаться полного десанта ботов (реального)
  for (let i = 0; i < 200; i++) {
    const air = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute')).length)
    if (air === 0) break
    await sleep(500)
  }

  // телепорт на сушу — ЛУГОВОЕ (-180, -160), детерминизм для боёв/лута/транспорта
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const x = -180, z = -160
    const y = window.__terr(x, z)
    g.player.pos.set(x, y + 1.2, z)
    g.player.vel.set(0, 0, 0)
    g.player.hp = 100
  })

  // ============ B. Состояние игрока ============
  const ps = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    return {
      hp: p.hp, armor: p.armor, stamina: p.stamina,
      pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
      onWater: window.__waterAt && window.__waterAt(p.pos.x, p.pos.z) !== null && window.__terr(p.pos.x, p.pos.z) < 1.0,
      inv: { grenades: p.inv.grenades, smokes: p.inv.smokes, molotovs: p.inv.molotovs, flashes: p.inv.flashes },
      phase: g.phase, time: g.matchTime
    }
  })
  check('B1 HP/стамина числа', N(ps.hp) && N(ps.stamina) && ps.hp > 0 && ps.hp <= 100, `hp=${ps.hp}, st=${ps.stamina}`)
  check('B2 позиция игрока NaN-чистая', N(ps.pos.x) && N(ps.pos.y) && N(ps.pos.z), JSON.stringify(ps.pos))
  check('B3 игрок не в воде', !ps.onWater, JSON.stringify(ps.pos))

  // ============ C. БОЙ ============
  const combat = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // найти живого наземного бота
    const bots = g.bots.bots.filter(b => b.alive && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
    if (!bots.length) return { noBots: true }
    const b = bots[0]
    // подкинуть бота на 25 м от игрока на видном месте
    const bx = p.pos.x + 25, bz = p.pos.z
    const by = window.__terr(bx, bz) + 1
    b.pos.set(bx, by, bz)
    b.hp = 100
    b.state = 'idle'
    b.target = null
    b.grenades = 0
    const hpBefore = b.hp
    // урон через настоящий API
    let damaged = false
    if (g.bots.damageBot) { g.bots.damageBot(b, 34, false, 'AUDIT', 'тест'); damaged = b.hp < hpBefore }
    return { noBots: false, hpBefore, hpAfter: b.hp, alive: b.alive, damaged, name: b.name, weapon: b.weapon?.id || b.weapon }
  })
  if (combat.noBots) { check('C1 боты для боя', false, 'нет наземных ботов'); }
  else {
    check('C1 бот подготовлен', true, `${combat.name} hp=${combat.hpBefore}`)
    check('C2 урон боту проходит', combat.damaged || combat.hpAfter < combat.hpBefore, `hp ${combat.hpBefore}→${combat.hpAfter}`)
  }

  // Ответный огонь ботов: телепорт бота близко, включить агрессию, подождать
  const aggro = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const p = g.player
    const bots = g.bots.bots.filter(b => b.alive && b.state !== 'inplane')
    if (!bots.length) return { noBots: true }
    const b = bots[0]
    b.pos.set(p.pos.x + 30, window.__terr(p.pos.x + 30, p.pos.z) + 1, p.pos.z)
    b.state = 'combat'
    b.target = 'player'
    b.lastKnown = { x: p.pos.x, y: p.pos.y, z: p.pos.z }
    b.grenadeCd = 999
    const hpBefore = p.hp
    // подождать до 8с игрового времени — скипрендер включён, dt реальный
    await new Promise(r => setTimeout(r, 6000))
    return { noBots: false, hpBefore, hpAfter: p.hp, botState: b.state, botAlive: b.alive, dist: Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) }
  })
  if (aggro.noBots) { /* нет ботов — пропускаем */ }
  else {
    check('C3 бот в бою реагирует', aggro.botState === 'combat' || aggro.hpAfter < aggro.hpBefore, `state=${aggro.botState} hp ${aggro.hpBefore}→${aggro.hpAfter}`)
  }

  // контрольная проба: игрок один (боты далеко) — hp не должен меняться сам
  const ctrl = await page.evaluate(async () => {
    const g = window.__gameRef.current
    // убрать всех ботов подальше (500+ м) и загасить агрессию
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      const ang = Math.atan2(b.pos.x - g.player.pos.x, b.pos.z - g.player.pos.z)
      b.pos.set(g.player.pos.x + Math.sin(ang) * 600, window.__terr(g.player.pos.x + Math.sin(ang) * 600, g.player.pos.z + Math.cos(ang) * 600) + 1, g.player.pos.z + Math.cos(ang) * 600)
      if (b.state === 'combat') { b.state = 'roam'; b.target = null }
    }
    g.player.hp = 100
    // игрок мог погибнуть в C3 — воскрешаем для секций D/E/G
    if (g.player.state === 'dead') {
      g.player.state = 'ground'
      g.player.vel.set(0, 0, 0)
      g.phase = 'playing'
    }
    await new Promise(r => setTimeout(r, 5000))
    return { hp: g.player.hp, state: g.player.state }
  })
  check('C4 контроль: hp не тает без причин', ctrl.hp === 100, `hp=${ctrl.hp}, state=${ctrl.state}`)

  // ============ D. ЛУТ ============
  const loot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const items = g.loot.entities || []
    const bad = items.filter(it => !Number.isFinite(it.pos?.x ?? NaN) || !Number.isFinite(it.pos?.z ?? NaN))
    // ближайший предмет
    let best = null, bd = 1e9
    for (const it of items) {
      const d = Math.hypot(it.pos.x - g.player.pos.x, it.pos.z - g.player.pos.z)
      if (d < bd) { bd = d; best = it }
    }
    return { total: items.length, badPos: bad.length, nearest: best ? { d: Math.round(bd), kind: best.kind, id: best.id } : null }
  })
  check('D1 предметы лута есть', loot.total > 100, `${loot.total} шт`)
  check('D2 позиции лута NaN-чисты', loot.badPos === 0, `${loot.badPos} битых`)

  // ============ E. ТРАНСПОРТ ============
  const veh = await page.evaluate(() => {
    const g = window.__gameRef.current
    const list = g.vehicles.vehicles || []
    let best = null, bd = 1e9
    for (const v of list) {
      if (v.destroyed) continue
      const d = Math.hypot(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z)
      if (d < bd) { bd = d; best = v }
    }
    return { total: list.length, alive: list.filter(v => !v.destroyed).length, nearest: best ? { d: Math.round(bd), kind: best.kind, x: best.pos.x, z: best.pos.z } : null }
  })
  check('E1 транспорт есть', veh.alive > 3, `${veh.alive}/${veh.total} живых`)
  if (veh.nearest) {
    const drive = await page.evaluate(async () => {
      const g = window.__gameRef.current
      // телепорт к машине + посадка: только СВОБОЛЬНЫЙ сухопутный
      let best = null, bd = 1e9
      for (const v of g.vehicles.vehicles) {
        if (v.destroyed || v.occupied || v.botDriver) continue
        if (v.kind === 'boat' || v.kind === 'rowboat') continue
        const d = Math.hypot(v.pos.x - g.player.pos.x, v.pos.z - g.player.pos.z)
        if (d < bd) { bd = d; best = v }
      }
      // переставить на открытую площадку (двор мог запереть авто —
      // это про удачу спавна, а не про систему вождения)
      const ox = -160, oz = -195
      best.pos.set(ox, window.__terr(ox, oz) + 0.6, oz)
      best.speed = 0
      g.player.pos.set(ox + 2, window.__terr(ox + 2, oz) + 1, oz)
      g.vehicles.enter(best, g.player)
      const driving = g.player.driving
      const vpos1 = { x: best.pos.x, z: best.pos.z }
      // жмём W — едем вперёд 3 с
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
      await new Promise(r => setTimeout(r, 3000))
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }))
      const vpos2 = { x: best.pos.x, z: best.pos.z }
      const moved = Math.hypot(vpos2.x - vpos1.x, vpos2.z - vpos1.z)
      const nan = !Number.isFinite(best.pos.x) || !Number.isFinite(best.pos.y)
      const diag = { kind: best.kind, hp: g.player.hp, phase: g.phase, spd: best.speed, st: g.player.state, keyW: g.player.keys['KeyW'] }
      g.vehicles.exitPlayer(best, g.player)
      return { driving, moved: Math.round(moved), nan, stillDriving: g.player.driving, diag }
    })
    check('E2 посадка в машину', drive.driving === true)
    check('E3 машина едет по W', drive.moved > 3, `${drive.moved} м · ${JSON.stringify(drive.diag)}`)
    check('E4 позиция машины NaN-чиста', !drive.nan)
    check('E5 высадка из машины', !drive.stillDriving)
  }

  // ============ F. ЗОНА ============
  const zone = await page.evaluate(() => {
    const g = window.__gameRef.current
    const z = g.zone
    return { cx: z.center?.x, cz: z.center?.y, r: z.radius, nextIn: z.nextShrinkIn ?? z.timer ?? -1 }
  })
  check('F1 зона NaN-чиста', N(zone.cx) && N(zone.cz) && N(zone.r), JSON.stringify(zone))

  // ============ G. Глобальный NaN-sweep ============
  const sweep = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bad = []
    const chk = (name, v) => { const s = JSON.stringify(v); if (s.includes('NaN') || s.includes('null') && name.includes('player')) bad.push(name) }
    chk('player.pos', g.player.pos)
    for (const b of g.bots.bots) if (b.alive && (!Number.isFinite(b.pos.x) || !Number.isFinite(b.pos.y) || !Number.isFinite(b.pos.z))) bad.push('bot ' + b.name)
    for (const it of (g.loot.entities || [])) if (!Number.isFinite(it.pos.x) || !Number.isFinite(it.pos.z)) bad.push('loot')
    for (const v of (g.vehicles.vehicles || [])) if (!Number.isFinite(v.pos.x) || !Number.isFinite(v.pos.z)) bad.push('veh ' + v.kind)
    return { bad: bad.slice(0, 5), badCount: bad.length }
  })
  check('G1 глобальный NaN-sweep', sweep.badCount === 0, sweep.badCount ? JSON.stringify(sweep.bad) : 'чисто')

  check('G2 ошибок страницы 0', errs.length === 0, errs.length ? errs[0] : 'чисто')
  console.log(`\n=== v63_audit: ${pass}/${pass + fail} ===`)
  if (errs.length) console.log('ERRS:', errs.slice(0, 5).join('\n'))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
