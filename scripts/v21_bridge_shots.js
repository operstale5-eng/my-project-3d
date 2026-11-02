// Диагностика v21c: скриншоты Каменского моста — вид вдоль палубы,
// вид сбоку с воды (профиль пандуса), вход на мост с суши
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

  // вода вдоль Р-1: где начинается/кончается (игрок плавает y<-0.9)
  const water = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    const wet = []
    for (let d = 60; d <= 400; d += 3) {
      const x = ax + ux * d, z = az + uz * d
      pl.pos.set(x, -0.5, z)
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
      await new Promise(r => setTimeout(r, 50))
      if (pl.pos.y < -0.9) wet.push(d)
    }
    // сухие интервалы
    const spans = []
    let start = wet[0]
    for (let i = 1; i <= wet.length; i++) {
      if (i === wet.length || wet[i] - wet[i - 1] > 6) { spans.push([start, wet[i - 1]]); start = wet[i] }
    }
    g.debugSkipRender = false
    return { spans: spans.map(s => [Math.round(s[0]), Math.round(s[1])]) }
  })
  console.log('вода вдоль Р-1 (интервалы d):', JSON.stringify(water.spans))

  // ОСЬ моста: пандус ~20м до воды, палуба плоская 6.521 c d≈113
  // серединa пролива
  const w0 = water.spans[0]?.[0] ?? 130, w1 = water.spans[0]?.[1] ?? 260
  const midD = (w0 + w1) / 2
  const axis = await page.evaluate(d => {
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    return { ux, uz, px: -uz, pz: ux, x: ax + ux * d, z: az + uz * d }
  }, midD)
  console.log('мост середина:', JSON.stringify(axis))

  const shots = [
    // 1) на палубе у пандуса, взгляд ВДОЛЬ моста (на юг, к Каменке): виден пандус
    { name: 'v21_bridge_along_ramp', pos: [axis.x + axis.ux * 8, 7.5, axis.z + axis.uz * 8], yaw: Math.atan2(axis.ux, axis.uz), pitch: -0.12, desc: 'на палубе, взгляд вдоль к пандусу' },
    // 2) в воде сбоку от середины, взгляд на палубу (перпендикуляр)
    { name: 'v21_bridge_side', pos: [axis.x - axis.px * 22, -1.2, axis.z - axis.pz * 22], yaw: Math.atan2(-(-axis.px), -(-axis.pz)) , pitch: 0.25, desc: 'с воды сбоку' },
    // 3) в воде сбоку ближе к пандусу
    { name: 'v21_bridge_ramp_side', pos: [axis.x - axis.ux * (midD - w0) * 0.8 - axis.px * 18, -1.2, axis.z - axis.uz * (midD - w0) * 0.8 - axis.pz * 18], yaw: Math.atan2(axis.px, axis.pz), pitch: 0.3, desc: 'с воды у пандуса' },
  ]
  for (const s of shots) {
    await page.evaluate(shot => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(shot.pos[0], shot.pos[1], shot.pos[2])
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
      pl.yaw = shot.yaw; pl.pitch = shot.pitch
      pl.crouched = false; pl.prone = false
    }, s)
    await sleep(900)
    await page.screenshot({ path: `/home/z/my-project/download/${s.name}.jpg`, type: 'jpeg', quality: 72 })
    console.log('снимок:', s.name, '—', s.desc)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
