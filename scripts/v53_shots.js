// v53_shots.js — скриншоты: СТРЕЛА (винт+палуба), Т3, ЧАЙКА
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v53'
fs.mkdirSync(DIR, { recursive: true })
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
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
    g.debugSkipRender = false
    g.player.takeDamage = () => 0
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    // скрыть HUD-оверлеи для чистых скринов
    const st = document.createElement('style')
    st.textContent = 'canvas ~ div, .snap-hide { display:none !important }'
    // не трогаем канвас; скрываем только подсказки захвата мыши
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(500)

  // 1. СТРЕЛА: вид на башню с юго-запада (винт + открытая палуба)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-258.5, 29.5, -288.5)   // с плато, чуть в стороне
    p.vel.set(0, 0, 0); p.grounded = true
    p.yaw = Math.atan2(-(-253.98 + 258.5), -(-285.5 + 288.5)) // на башню
    p.pitch = 0.12
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v53_strela_view.jpg`, type: 'jpeg', quality: 88 })

  // 2. СТРЕЛА: вид СВЕРХУ с палубы на винт (открытая половина)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-253.0, 33.0, -286.0)
    p.vel.set(0, 0, 0); p.grounded = true
    p.yaw = -Math.PI / 2 + 0.4
    p.pitch = -0.55
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v53_strela_deck.jpg`, type: 'jpeg', quality: 88 })

  // 3. Т3: вид на винт с земли (восток)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(48, 13.2, -543)
    p.vel.set(0, 0, 0); p.grounded = true
    p.yaw = Math.atan2(-(42 - 48), -(-550 + 543))
    p.pitch = 0.55
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v53_t3_stairs.jpg`, type: 'jpeg', quality: 88 })

  // 4. ЧАЙКА: общий вид с юго-востока
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-449.5, 6.5, -19.5)
    p.vel.set(0, 0, 0); p.grounded = true
    p.yaw = Math.atan2(-(-455 + 449.5), -(-25.4 + 19.5))
    p.pitch = 0.28
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v53_chayka_view.jpg`, type: 'jpeg', quality: 88 })

  // 5. ЧАЙКА: с воды/трамплина — вид с севера (открытая сторона)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-455, 4.5, -34)
    p.vel.set(0, 0, 0); p.grounded = true
    p.yaw = Math.PI
    p.pitch = 0.5
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v53_chayka_jump.jpg`, type: 'jpeg', quality: 88 })

  console.log('ERRORS:', errs.length ? errs.slice(0, 4) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
