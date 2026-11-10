// v65_shots2.js — пересъёмка после визуальных правок (мачты 0.11,
// шкивы, канат 0.05): 1) палуба 10-го СНАРУЖИ стены (в прошлый раз
// игрок попал телепортом ВНУТРЬ глухой коробки — «чёрная дыра» была
// тёмной шахтой); 2) фасад в ЛОБ с 65 м — проверка тайлинга плитки
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(478, 10.5, 428)
  })
  await sleep(2000)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  const look = async (name, px, py, pz, tx, ty, tz, pitch, wait = 2800) => {
    await page.evaluate(([px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
    }, [px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `download/v65/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // палуба 10-го снаружи: игрок на выступе (z>435.2), взгляд на запад вдоль перил + паз люльки
  await look('v65_deck10', 476, 38.2, 436.8, 464, 37.5, 438.4, -0.02)
  // фасад в лоб с 65 м (высота середины палуб): тайлинг панелей ровный?
  await look('v65_facade_mid', 478, 42, 500, 478, 48, 435, -0.05)
  // мачты/люлька с отъездом: видно решётку и шкивы
  await look('v65_hoist', 475, 11.2, 447, 470, 30, 436, 0.42)

  await browser.close()
  console.log('done')
}

main().catch(e => { console.error('CRASH', e); process.exit(2) })
