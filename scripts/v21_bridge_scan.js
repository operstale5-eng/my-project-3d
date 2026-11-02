// Диагностика v21b: найти Каменский мост, скриншоты палубы/пандуса,
// профиль Y при ходьбе по мосту (ступеньки?)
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

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true // скан без отрисовки — быстрее и стабильнее
    const pl = g.player
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
  })

  // --- скан дороги KAMENKA->ЦЕНТРАЛЬНЫЙ: где палуба? ---
  const scan = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    const samples = []
    for (let d = 0; d <= len; d += 4) {
      const x = ax + ux * d, z = az + uz * d
      pl.pos.set(x, 30, z)
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
      pl.keys = {}
      await new Promise(r => setTimeout(r, 60))
      samples.push({ d, y: +pl.pos.y.toFixed(2) })
    }
    // мост: интервалы, где y > 5.5 (выше рельефа у берегов) — палуба
    let b0 = -1, b1 = -1
    for (const s of samples) {
      if (s.y > 5.5 && s.d > 80 && s.d < 600) {
        if (b0 < 0) b0 = s.d
        b1 = s.d
      }
    }
    window.__bridgeStart = b0
    return { samples: samples.filter(s => s.d > 80 && s.d < 620 && s.y > 1), b0, b1 }
  })
  console.log('=== СКАН Р-1 KAMENKA->ЦЕНТРАЛЬНЫЙ (высота пола игрока) ===')
  for (const s of scan.samples) console.log(`d=${s.d} y=${s.y}`)
  console.log(`bridge: d=[${scan.b0}, ${scan.b1}]`)

  // --- ходьба по мосту: профиль Y ---
  const walk = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    // старт за 30 м до начала палубы (из скана)
    const startD = window.__bridgeStart ? window.__bridgeStart - 30 : 150
    pl.pos.set(ax + ux * startD, 30, az + uz * startD)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.hp = 100
    pl.yaw = Math.atan2(-ux, -uz) // forward=(ux,uz)
    pl.pitch = -0.05
    pl.keys = { KeyW: true }
    const prof = []
    for (let i = 0; i < 70; i++) {
      await new Promise(r => setTimeout(r, 300))
      const d = (pl.pos.x + 520) * ux + (pl.pos.z - 480) * uz
      prof.push({ d: +d.toFixed(1), y: +pl.pos.y.toFixed(3), gr: pl.grounded ? 1 : 0 })
    }
    pl.keys = {}
    return prof
  })
  console.log('\n=== ПРОФИЛЬ ХОДЬБЫ (шаг 0.3 с ≈ 1.65 м) ===')
  let prev = null, stepJumps = 0
  for (const p of walk) {
    if (prev !== null && Math.abs(p.y - prev) > 0.3) stepJumps++
    prev = p.y
    console.log(`d=${p.d} y=${p.y} gr=${p.gr}`)
  }
  console.log(`скачков Y>0.3: ${stepJumps}`)

  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
