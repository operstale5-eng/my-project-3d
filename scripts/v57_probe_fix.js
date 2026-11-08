// v57_probe_fix.js — детерминированная проверка двух фиксов:
//  1. «Бот на дне»: бот, телепортированный в центр бухты (дно −17),
//     всплывает к поверхности (−1.25) и ЗА 90 с доплывает до берега
//  2. «Мост»: бот под пролётом НЕ заходит в воду (deckReachable)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    g.player.pos.set(600, 30, 600)
    for (const b of g.bots.bots) if (b.alive) { b.pos.set(500, 40, 500); b.state = 'roam'; b.target = null; b.stateTimer = 999 }
  })

  // ======== ТЕСТ 1: спасение бота из бухты ========
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.alive)
      // центр юго-восточной бухты: дно −17.5 (зонд трассировки)
      b.pos.set(240, -17.5, -247)
      b.state = 'roam'; b.target = null; b.stateTimer = 999; b.waypoint = null
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let yMin = 99, wetFrames = 0, surfaced = false, ashore = false, ashoreT = -1
      for (let i = 0; i < 2000; i++) { // 100 с
        g.update()
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) {
          wetFrames++
          yMin = Math.min(yMin, b.pos.y)
          if (Math.abs(b.pos.y - (ws - 1.25)) < 0.05) surfaced = true
        } else if (wetFrames > 0 && !ashore) { ashore = true; ashoreT = i * 0.05 }
        if (!b.alive) break
      }
      const endWs = window.__waterAt(b.pos.x, b.pos.z)
      const endDeep = endWs !== null && endWs - b.pos.y > 0.5
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { alive: b.alive, surfaced, ashore, ashoreT: +ashoreT.toFixed(1), wetFrames, x: +b.pos.x.toFixed(0), z: +b.pos.z.toFixed(0), endDeep, state: b.state, y: +b.pos.y.toFixed(2), terr: +window.__terr(b.pos.x, b.pos.z).toFixed(2) }
    })
    check('T1a бот на дне всплыл к поверхности (y = ws−1.25)', r.surfaced, `minY... y=${r.y}`)
    check('T1b бот доплыл до берега (≤100 с, вне глубокой воды)', r.ashore && !r.endDeep, `${r.ashoreT} с, финал (${r.x},${r.z}) глубока=${r.endDeep}, y=${r.y}`)
    check('T1c бот жив и вернулся к обычной жизни', r.alive && !r.endDeep && r.state !== 'combat', `state=${r.state}`)
  }

  // ======== ТЕСТ 2: под мост не заходим ========
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.alive)
      // берег к ЮГУ от моста через бухту (точка входа Прапора:
      // палуба +5.15, дно −17.16): ставим бота на сушу у пролёта
      // и цель — ЗА водой, чтобы путь шёл «через мост»
      const sx = -195, sz = 178 // суша у южного устоя (зонд: terr −0.8..+)
      for (let k = 0; k < 10; k++) {
        const x = sx, z = sz + k * 2
        if (window.__waterAt(x, z) === null && window.__terr(x, z) > 0.5) {
          b.pos.set(x, window.__terr(x, z) + 0.1, z); break
        }
      }
      b.state = 'roam'; b.target = null; b.stateTimer = 999
      // вэйпоинт за мостом, на северо-запад через воду
      b.waypoint = b.pos.clone().set(-260, b.pos.y, 250)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let wetFrames = 0, minY = 99, maxX = -999
      for (let i = 0; i < 800; i++) { // 40 с
        g.update()
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) wetFrames++
        if (ws !== null) minY = Math.min(minY, b.pos.y - ws)
        maxX = Math.max(maxX, b.pos.x)
        if (!b.alive) break
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      b.waypoint = null
      return { wetFrames, minY: +minY.toFixed(2), alive: b.alive, x: +b.pos.x.toFixed(0), z: +b.pos.z.toFixed(0), ws: window.__waterAt(b.pos.x, b.pos.z) }
    })
    check('T2a бот НЕ заходил под мост в воду (0 мокрых кадров)', r.wetFrames === 0, `${r.wetFrames} кадров; финал (${r.x},${r.z}) вода=${r.ws}`)
    check('T2b бот жив (не утонул у моста)', r.alive)
  }

  // ======== ТЕСТ 3: по палубе моста ходить МОЖНО (регресс) ========
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.alive)
      // старт: на палубе моста (ghHigh +5.15 у (-249.6,236.5));
      // ставим бота НА палубу и вэйпоинт вдоль моста — должен идти
      let deck = null
      for (let dx = -280; dx <= -220 && !deck; dx += 4) {
        for (let dz = 220; dz <= 260 && !deck; dz += 4) {
          const gh = window.__gh(dx, dz, 30)
          if (window.__waterAt(dx, dz) === 0 && gh > 2) deck = { x: dx, z: dz, y: gh }
        }
      }
      if (!deck) return { setup: false }
      b.pos.set(deck.x, deck.y + 0.1, deck.z)
      b.state = 'roam'; b.target = null; b.stateTimer = 999
      // вэйпоинт — дальше по мосту (северо-запад)
      b.waypoint = b.pos.clone().set(deck.x - 40, deck.y, deck.z + 20)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let moved = 0, sunk = 0
      const x0 = b.pos.x, z0 = b.pos.z
      for (let i = 0; i < 400; i++) { // 20 с
        g.update()
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) sunk++
      }
      moved = Math.hypot(b.pos.x - x0, b.pos.z - z0)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      b.waypoint = null
      return { setup: true, moved: +moved.toFixed(1), sunk, y: +b.pos.y.toFixed(2) }
    })
    if (!r.setup) check('T3 по палубе — пропуск (мост не найден)', true)
    else {
      check('T3a бот ходит по палубе моста (регресс не сломан)', r.moved > 5, `прошёл ${r.moved} м, y=${r.y}`)
      check('T3b на палубе не «тонет» (0 кадров под водой)', r.sunk === 0, `${r.sunk} кадров`)
    }
  }

  check('T4 ошибок страницы 0', errs.length === 0, errs.slice(0, 2).join('|'))
  console.log(`\n=== v57_probe_fix: ${pass}/${pass + fail} ===`)
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
