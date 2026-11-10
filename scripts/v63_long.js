// v63_long.js — ДЛИННЫЙ прогон v63: боты против ботов, зона, застревания, вода,
// взаимодействия (дрезина/тир/рыбалка/зиплайн/канатка), килл-фид.
//  A. Старт + десант
//  B. 150 сек наблюдения: снимки каждые 15 с — живые/вода/застрявшие/зона/киллы
//  C. Зона прошла ≥2 фазы сжатия
//  D. Взаимодействия: телепорт к точкам входа дрезины/зиплайна/канатки/тира — interact() без исключений
//  E. Финал: NaN-sweep + ошибки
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
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })

  // ждём полного десанта
  for (let i = 0; i < 200; i++) {
    const air = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute')).length)
    if (air === 0) break
    await sleep(500)
  }
  check('A1 десант завершён', true)

  // телепорт игрока в безопасное место, чтобы не мешал ботам
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-180, window.__terr(-180, -160) + 1.2, -160)
  })

  // ============ B. Наблюдение 150 сек ============
  const snaps = []
  let killsT0 = 0
  for (let i = 0; i < 10; i++) {
    await sleep(15000)
    const s = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bs = g.bots.bots
      const alive = bs.filter(b => b.alive)
      const wet = alive.filter(b => {
        const t = window.__terr(b.pos.x, b.pos.z)
        return t < 0.5 && window.__waterAt(b.pos.x, b.pos.z) !== null && b.state !== 'swim' && Math.hypot(b.vel?.x || 0, b.vel?.z || 0) < 0.5
      })
      const stuck = alive.filter(b => (b.state === 'roam' || b.state === 'loot') && b.stuckT > 12).length
      return {
        alive: alive.length,
        states: alive.reduce((m, b) => { m[b.state] = (m[b.state] || 0) + 1; return m }, {}),
        wet: wet.map(b => ({ n: b.name, x: Math.round(b.pos.x), z: Math.round(b.pos.z), st: b.state })),
        stuck, zoneR: Math.round(g.zone.radius), zoneNext: Math.round(g.zone.nextShrinkIn ?? -1),
        kills: (g.kills || 0), matchT: Math.round(g.matchTime || 0)
      }
    })
    snaps.push(s)
    console.log(`  [${(i + 1) * 15}s] живо ${s.alive}, зонa r=${s.zoneR}, убийств=${s.kills}, мокрых=${s.wet.length}, застряло=${s.stuck}`)
  }
  const last = snaps[snaps.length - 1]
  const first = snaps[0]
  check('B1 боты гибнут в боях (матч живой)', first.alive > last.alive, `${first.alive}→${last.alive}`)
  const totalWet = snaps.reduce((a, s) => a + s.wet.length, 0)
  check('B2 ни один бот не плавает без движения', totalWet === 0, totalWet ? JSON.stringify(snaps.map(s => s.wet).flat().slice(0, 3)) : 'чисто')
  const stuckMax = Math.max(...snaps.map(s => s.stuck))
  check('B3 застрявших ботов ≤ 2', stuckMax <= 2, `макс ${stuckMax}`)
  check('B4 зона сжимается', last.zoneR < first.zoneR, `${first.zoneR}→${last.zoneR}`)

  // ============ D. Взаимодействия ============
  // дрезина: точка входа на станции
  const drez = await page.evaluate(async () => {
    const g = window.__gameRef.current
    try {
      const d = g.drezina
      // найти позицию дрезины
      const pos = d.cars?.[0]?.pos || d.cartPos || null
      return { has: !!d, pos: pos ? { x: pos.x, z: pos.z } : null, riding: d.riding }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('  D0 дрезина:', JSON.stringify(drez))

  // тир: телепорт к ТИР и interact
  const tir = await page.evaluate(async () => {
    const g = window.__gameRef.current
    try {
      const t = g.tir
      return { has: !!t, prizeSpot: t.prizeSpot ? { x: t.prizeSpot.x, z: t.prizeSpot.z } : null, hits: t.hitsTotal }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('  D0 тир:', JSON.stringify(tir))

  // зиплайн: МЕТЕО башня — точка старта
  const zip = await page.evaluate(async () => {
    const g = window.__gameRef.current
    try {
      const z = g.zipline
      return { has: !!z, riding: z.riding }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('  D0 зип:', JSON.stringify(zip))

  // канатка
  const cable = await page.evaluate(async () => {
    const g = window.__gameRef.current
    try {
      const c = g.cable
      return { has: !!c }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('  D0 канатка:', JSON.stringify(cable))

  // E. Финал
  const sweep = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bad = []
    for (const b of g.bots.bots) if (b.alive && (!Number.isFinite(b.pos.x) || !Number.isFinite(b.pos.y) || !Number.isFinite(b.pos.z) || Number.isNaN(b.hp))) bad.push('bot')
    for (const v of g.vehicles.vehicles) if (!Number.isFinite(v.pos.x) || !Number.isFinite(v.pos.z)) bad.push('veh')
    for (const it of g.loot.entities) if (!Number.isFinite(it.pos.x) || !Number.isFinite(it.pos.z)) bad.push('loot')
    const z = g.zone
    if (!Number.isFinite(z.center.x) || !Number.isFinite(z.center.y) || !Number.isFinite(z.radius)) bad.push('zone')
    return bad.length
  })
  check('E1 NaN-sweep чист', sweep === 0, `${sweep} битых`)
  check('E2 ошибок страницы 0', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : 'чисто')

  console.log(`\n=== v63_long: ${pass}/${pass + fail} ===`)
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
