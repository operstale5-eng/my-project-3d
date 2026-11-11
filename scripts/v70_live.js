// v70_live.js — живой тест v70 «ЗАПАСКУ» (репорт «сближение зоны
// начинается с первых секунд — сделай немного дольше»):
//  A. Матч → прыжок → таймер зоны ≈ 90 (было 50), state 'waiting'
//  B. В САМОЛЁТЕ таймер НЕ тикает (гейт phase !== 'plane')
//  C. HUD: «сузится через 1:2x» — минутный формат на старте
//  D. 40 с на земле (прямой zone.update(40)) — всё ещё waiting,
//     таймер ~48; урона нет (внутри зоны)
//  E. +50 с — переход в shrinking: shrink 45, лейбл «ЗОНА СУЖАЕТСЯ»
//  F. +10 с сжатия — радиус реально уменьшился, phaseIndex 0
//  G. РЕГРЕССИЯ: NaN/ошибки страницы нет
const fs = require('fs')
const LOG = '/tmp/v70_live.log'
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

  // ---------- B. в самолёте таймер НЕ тикает ----------
  const inPlane = await page.evaluate(() => {
    const g = window.__gameRef.current, z = g.zone
    return { st: z.state, timer: +z.timer.toFixed(2), ph: g.phase }
  })
  log('B in-plane: ' + JSON.stringify(inPlane))
  check('B1 в самолёте: state waiting, timer=90 БЕЗ тика (гейт phase)',
    inPlane.st === 'waiting' && inPlane.timer === 90, `timer=${inPlane.timer}`)

  // ---------- A/C. прыжок → таймер пошёл, HUD минутный ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.hp = 100
  })
  await sleep(1500)
  const afterJump = await page.evaluate(() => {
    const g = window.__gameRef.current, z = g.zone, p = g.player
    return { ph: g.phase, st: z.state, timer: +z.timer.toFixed(2), label: z.label(), hp: p.hp }
  })
  log('A after-jump: ' + JSON.stringify(afterJump))
  check('A1 после прыжка: phase playing, state waiting',
    afterJump.ph === 'playing' && afterJump.st === 'waiting', `${afterJump.ph}/${afterJump.st}`)
  check('A2 таймер ~90 (±3 с на наш сплит)', Math.abs(afterJump.timer - 90) <= 3, `timer=${afterJump.timer}`)
  check('C1 HUD: «сузится через 1:2x/1:3x» (90 с = минутный формат)',
    /сузится через 1:[23]\d/.test(afterJump.label), `"${afterJump.label}"`)

  // ---------- D. 40 «земельных» секунд — сужения НЕТ ----------
  // (игрока приземляем на ОСТРОВ: в точке прыжка над океаном он
  // законно вне круга 756 — это не кейс репорта)
  const mid = await page.evaluate(() => {
    const g = window.__gameRef.current, z = g.zone, p = g.player
    p.pos.set(-64, 9.15, 639); p.yaw = Math.PI; p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'; p.hp = 100
    const before = { r: z.radius }
    z.update(40, p.pos)          // 40 с матча: спуск+высадка
    return {
      st: z.state, timer: +z.timer.toFixed(2), label: z.label(),
      r0: +before.r.toFixed(1), r1: +z.radius.toFixed(1),
      outside: z.outside(p.pos.x, p.pos.z), hp: +p.hp.toFixed(1),
    }
  })
  log('D mid: ' + JSON.stringify(mid))
  check('D1 через 40 с на земле: ЕЩЁ waiting (репорт-кейс закрыт)',
    mid.st === 'waiting', mid.st)
  check('D2 таймер ~48–50 (90−40)', mid.timer > 44 && mid.timer < 51, `timer=${mid.timer}`)
  check('D3 радиус НЕ тронут (756)', Math.abs(mid.r1 - mid.r0) < 0.01, `${mid.r0}→${mid.r1}`)
  check('D4 урона нет: игрок внутри зоны', !mid.outside, 'outside=false')

  // ---------- E. +50 с → СУЖЕНИЕ СТАРТОВАЛО ----------
  const shrink = await page.evaluate(() => {
    const g = window.__gameRef.current, z = g.zone, p = g.player
    z.update(50, p.pos)
    return { st: z.state, timer: +z.timer.toFixed(2), label: z.label(), idx: z.phaseIndex }
  })
  log('E shrink: ' + JSON.stringify(shrink))
  check('E1 +50 с: state shrinking, shrink 45', shrink.st === 'shrinking' && shrink.timer <= 45,
    `${shrink.st}/${shrink.timer}`)
  check('E2 лейбл «ЗОНА СУЖАЕТСЯ»', /Зона СУЖАЕТСЯ/.test(shrink.label), `"${shrink.label}"`)
  check('E3 phaseIndex 0 (фаза ещё 1-я)', shrink.idx === 0, `idx=${shrink.idx}`)

  // ---------- F. 10 с сжатия — радиус реально падает ----------
  const moved = await page.evaluate(() => {
    const g = window.__gameRef.current, z = g.zone
    const r0 = z.radius
    z.update(10, g.player.pos)
    return { r0: +r0.toFixed(1), r1: +z.radius.toFixed(1), d: +(r0 - z.radius).toFixed(1) }
  })
  log('F moved: ' + JSON.stringify(moved))
  check('F1 за 10 с сжатия радиус упал ≥30 м', moved.d >= 30, `${moved.r0}→${moved.r1} (−${moved.d})`)

  // ---------- G. регрессия ----------
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const nan = [g.player.pos.x, g.player.pos.y, g.player.pos.z, g.zone.radius,
      g.zone.center.x, g.zone.center.y].some(v => Number.isNaN(v))
    return { nan }
  })
  log('G reg: ' + JSON.stringify(reg))
  check('G1 NaN нет', !reg.nan)
  check('G2 ошибок страницы нет', errors.length === 0, errors.slice(0, 2).join('; '))

  log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
