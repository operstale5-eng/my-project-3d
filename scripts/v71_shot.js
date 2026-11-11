// v71_shot.js — релизные кадры ГСК «КОНТУР»: проулок с рядами и
// транспортом, открытый бокс (интерьер с лутом), эстакада+верстак,
// миникарта с пиктограммой «ГСК»
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  fs.mkdirSync('download/v71', { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  const cam = (px, py, pz, yaw, pitch) => page.evaluate(({ px, py, pz, yaw, pitch }) => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(px, py, pz); p.yaw = yaw; p.pitch = pitch
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    g.debugSkipRender = false
    g.update()
  }, { px, py, pz, yaw, pitch })

  // 1. проулок с запада (арка за спиной, мото у бокса)
  await cam(-630, 6.4, -110, Math.PI * 0.5, -0.04)
  await sleep(1200)
  await page.screenshot({ path: 'download/v71/v71_street.jpg', type: 'jpeg', quality: 80 })

  // 2. открытый бокс A1 изнутри проулка (рольставня поднята, лут внутри)
  await cam(-620, 6.4, -113.5, 0, -0.05)
  await sleep(1200)
  await page.screenshot({ path: 'download/v71/v71_open_box.jpg', type: 'jpeg', quality: 80 })

  // 3. эстакада + верстак + бочки (восточный торец)
  await cam(-608, 6.4, -113, Math.PI * 0.55, -0.02)
  await sleep(1200)
  await page.screenshot({ path: 'download/v71/v71_ramp_bench.jpg', type: 'jpeg', quality: 80 })

  // 4. караулка с дверью (запад, у входа)
  await cam(-630, 6.4, -125, Math.PI * 0.95, -0.03)
  await sleep(1200)
  await page.screenshot({ path: 'download/v71/v71_hut.jpg', type: 'jpeg', quality: 80 })

  // 5. миникарта с пиктограммой ГСК (запад карты)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const hud = document.querySelector('canvas.minimap, img.minimap, [data-minimap]')
    if (hud) hud.scrollIntoView()
  })
  await sleep(400)
  const withMap = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    // телепорт на запад — миникарта центрируется на игроке
    const p = g.player
    p.pos.set(-614, 6.4, -110); p.yaw = 0; p.pitch = 0
    g.update()
    return true
  })
  await sleep(900)
  await page.screenshot({ path: 'download/v71/v71_minimap.jpg', type: 'jpeg', quality: 80 })
  console.log('снято:', withMap)
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
