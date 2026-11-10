// v63_wet.js — точечная проверка: боты у ГЭС (-110,209) и на восточном берегу (300,-374):
// двигаются ли, где стоят (вода/суша), чем заняты
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('ERR', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  for (let i = 0; i < 200; i++) {
    const air = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && (b.state === 'inplane' || b.state === 'freefall' || b.state === 'parachute')).length)
    if (air === 0) break
    await sleep(500)
  }
  await sleep(60000) // дать бою разгореться

  // телепорт ботов в две проверяемые точки и наблюдение 30 с
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const bs = g.bots.bots.filter(b => b.alive)
    // 1-й бот — к ГЭС
    if (bs[0]) {
      bs[0].pos.set(-110, window.__terr(-110, 209) + 1, 209)
      bs[0].state = 'roam'; bs[0].target = null
    }
    // 2-й бот — на восточный берег
    if (bs[1]) {
      bs[1].pos.set(300, window.__terr(300, -374) + 1, -374)
      bs[1].state = 'tozone'; bs[1].target = null
    }
  })
  const probe = async () => page.evaluate(() => {
    const g = window.__gameRef.current
    const bs = g.bots.bots.filter(b => b.alive)
    const out = []
    for (const b of bs) {
      const t = window.__terr(b.pos.x, b.pos.z)
      const w = window.__waterAt(b.pos.x, b.pos.z)
      if (t < 0.5 && w !== null) out.push({ n: b.name, x: Math.round(b.pos.x), z: Math.round(b.pos.z), y: Math.round(b.pos.y * 10) / 10, terr: Math.round(t * 10) / 10, water: Math.round(w * 10) / 10, st: b.state, spd: Math.round((b.speedNow || 0) * 10) / 10 })
    }
    return out
  })
  const s1 = await probe()
  console.log('SNAP1 мокрые:', JSON.stringify(s1))
  await sleep(15000)
  const s2 = await probe()
  console.log('SNAP2 мокрые (15с):', JSON.stringify(s2))
  await sleep(15000)
  const s3 = await probe()
  console.log('SNAP3 мокрые (30с):', JSON.stringify(s3))

  // детальное окружение точки ГЭС: где суша?
  const env = await page.evaluate(() => {
    const pts = []
    for (let dx = -30; dx <= 30; dx += 10) for (let dz = -30; dz <= 30; dz += 10) {
      const x = -110 + dx, z = 209 + dz
      const t = window.__terr(x, z), w = window.__waterAt(x, z)
      pts.push({ x, z, t: Math.round(t * 10) / 10, w: w === null ? null : Math.round(w * 10) / 10 })
    }
    return pts
  })
  console.log('ENV ГЭС:', JSON.stringify(env))
  const env2 = await page.evaluate(() => {
    const pts = []
    for (let dx = -30; dx <= 30; dx += 15) for (let dz = -30; dz <= 30; dz += 15) {
      const x = 300 + dx, z = -374 + dz
      const t = window.__terr(x, z), w = window.__waterAt(x, z)
      pts.push({ x, z, t: Math.round(t * 10) / 10, w: w === null ? null : Math.round(w * 10) / 10 })
    }
    return pts
  })
  console.log('ENV берег:', JSON.stringify(env2))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
