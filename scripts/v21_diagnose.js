// Диагностика v21: (1) лестница на 2 этаж, (2) «ступеньки» дороги на мосту
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  console.log('=== матч запущен ===')

  // =========== ТЕСТ 1: ЛЕСТНИЦА НА 2 ЭТАЖ ===========
  const stairs = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const t = g.world.towns.find(t => t.name === 'КАМЕНКА')
    const b = t.buildings.find(b => b.type === 'twostory')
    const baseY = 8 // KAMENKA baseH
    const stairX = b.cx - b.w / 2 + 0.7
    const stairZ = b.cz + b.d / 2 - 0.5
    pl.pos.set(stairX + 0.25, baseY + 0.05, stairZ - 0.25)
    pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = 0; pl.pitch = 0 // лицом на север (лестница идёт на север)
    pl.crouched = false; pl.prone = false
    pl.keys['KeyW'] = true
    const log = []
    await new Promise(r => setTimeout(r, 14000))
    for (let i = 0; i < 28; i++) {
      log.push([+pl.pos.x.toFixed(2), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(2), pl.state, pl.grounded ? 1 : 0])
      await new Promise(r => setTimeout(r, 500))
    }
    pl.keys['KeyW'] = false
    return { b: { cx: b.cx, cz: b.cz, w: b.w, d: b.d }, baseY, log }
  })
  console.log('\n=== ТЕСТ 1: лестница 2 этаж (КАМЕНКА) ===')
  console.log('здание:', JSON.stringify(stairs.b), 'baseY=', stairs.baseY, 'пол 2 эт =', stairs.baseY + 3.325)
  let maxY = -1e9, fellThrough = false
  for (const s of stairs.log) {
    console.log(`x=${s[0]} y=${s[1]} z=${s[2]} st=${s[3]} gr=${s[4]}`)
    if (s[1] > maxY) maxY = s[1]
    if (s[1] < stairs.baseY - 0.8) fellThrough = true
  }
  console.log(`MAX Y = ${maxY} (цель ${stairs.baseY + 3.325}), провалился: ${fellThrough}`)

  // =========== ТЕСТ 2: МОСТ — профиль палубы при ходьбе ===========
  const bridge = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    // ищем коллайдеры палубы: (y1-y0)==0.68
    const decks = g.world.colliders.filter(c => c.kind === 'box' && Math.abs((c.y1 - c.y0) - 0.68) < 0.02)
    // группируем по кластеру (KAMENSKIY: ближе к (-292, 317))
    let best = null, bestD = 1e9
    for (const c of decks) {
      const d = Math.hypot(c.cx + 292, c.cz - 317)
      if (d < bestD) { bestD = d; best = c }
    }
    // ось: Р-1 КАМЕНКА(-520,480) -> ЦЕНТРАЛЬНЫЙ(0,0)
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    // проходим по оси, пишем высоту «пола» игрока
    const prof = []
    for (let d = 0; d <= len; d += 2) {
      const x = ax + ux * d, z = az + uz * d
      // ставим игрока и читаем floor
      const y = window.__floorProbe ? null : null
      prof.push({ d: +d.toFixed(1), x: +x.toFixed(1), z: +z.toFixed(1) })
    }
    return { nDecks: decks.length, best: best ? { cx: +best.cx.toFixed(1), cz: +best.cz.toFixed(1), y1: +best.y1.toFixed(2) } : null }
  })
  console.log('\n=== ТЕСТ 2: коллайдеры палубы мостов ===')
  console.log('всего ячеек палубы:', bridge.nDecks, 'ближайший к Каменскому:', JSON.stringify(bridge.best))

  // =========== ТЕСТ 3: ходьба по мосту вдоль оси — профиль Y ===========
  const walk = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    // начало моста: ищем где коллайдеры палубы начинаются
    const decks = g.world.colliders.filter(c => c.kind === 'box' && Math.abs((c.y1 - c.y0) - 0.68) < 0.02)
    // каменский мост: коллайдеры ближе 250 к (-292,317)
    const kd = decks.filter(c => Math.hypot(c.cx + 292, c.cz - 317) < 250)
    // параметры оси через центры
    const ds = kd.map(c => (c.cx + 520) * ux + (c.cz - 480) * uz)
    const dMin = Math.min(...ds), dMax = Math.max(...ds)
    const out = { dMin: +dMin.toFixed(1), dMax: +dMax.toFixed(1), n: kd.length, prof: [] }
    // ставим игрока на начало моста и идём вдоль оси
    pl.keys = {}
    pl.pos.set(ax + ux * (dMin - 6), 25, az + uz * (dMin - 6))
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.hp = 100
    pl.yaw = Math.atan2(-ux, -uz) // forward = (-sin yaw, -cos yaw) = (ux, uz)
    pl.pitch = 0
    pl.keys['KeyW'] = true
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 250))
      const d = (pl.pos.x + 520) * ux + (pl.pos.z - 480) * uz
      out.prof.push({ d: +d.toFixed(1), y: +pl.pos.y.toFixed(3), gr: pl.grounded ? 1 : 0 })
    }
    pl.keys['KeyW'] = false
    return out
  })
  console.log('\n=== ТЕСТ 3: профиль ходьбы по Каменскому мосту ===')
  console.log(`мост от d=${walk.dMin} до d=${walk.dMax} (${walk.n} ячеек)`)
  let prevY = null, jumps = 0
  for (const p of walk.prof) {
    if (prevY !== null && Math.abs(p.y - prevY) > 0.35) jumps++
    prevY = p.y
  }
  for (let i = 0; i < walk.prof.length; i += 2) {
    const p = walk.prof[i]
    console.log(`d=${p.d} y=${p.y} gr=${p.gr}`)
  }
  console.log(`скачков Y > 0.35 между семплами (0.5 c): ${jumps}`)

  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
