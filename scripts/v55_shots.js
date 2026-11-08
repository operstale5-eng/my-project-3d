// ============================================================
// v55_shots.js — ХУДОЖЕСТВЕННЫЕ СКРИНШОТЫ ГЭС «ПРИЛИВ» (v55)
// отдельный чистый матч: день, без дождя, боты далеко, godmode
// перед каждым кадром. Снимки:
//   v55_dam_waterfall — плотина с воды бухты (водослив, откос)
//   v55_crest_view    — с гребня: озеро+водослив+бухта
//   v55_hall          — машинный зал с ЮВ (ворота, окна, мачта)
//   v55_pier_lake     — пирс и вёсельная лодка на «ТИХОМ»
//   v55_map           — большая карта: озеро, плотина, подписи
//   v55_lake_shore    — берег озера с воды (пляж, лес)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v55'
fs.mkdirSync(DIR, { recursive: true })

async function shot(page, name) {
  await page.screenshot({ path: `${DIR}/${name}.jpg`, quality: 84, type: 'jpeg' })
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  // баннер «КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ» (z-[38]) перекрывает
  // центр каждого кадра в headless (pointer lock недоступен) —
  // прячем ДОМ-стилем, чтобы снимать чистые сцены
  await page.addStyleTag({ content: 'div.z-\\[38\\] { display:none !important }' })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  // высадка + ДЕНЬ + чистое небо + боты далеко
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    // день (кульминация p=0.30) и чистая погода
    g.matchTime = 630 * 0.26
    g.weather.active = false
    g.weather.foggy = false
    if (g.weather.mesh) g.weather.mesh.visible = false
    // ботов — подальше от гидроузла (не мешают съёмке)
    for (const b of g.bots.bots) { b.pos.set(500 + b.id * 3, 10, -450 - b.id * 2); b.target = null }
    for (let i = 0; i < 40; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    g.player.hp = 100
  })
  await sleep(2200)

  const place = (x, z, yaw, pitch) => page.evaluate(([x, z, yaw, pitch]) => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'
    p.pos.set(x, window.__terr(x, z) + 0.02, z)
    p.yaw = yaw
    p.pitch = pitch
    p.hp = 100
    p.inv.slots[0].weaponId = 'akm'
    p.inv.activeSlot = 0
    p.inv.slots[0].mag = 30
  }, [x, z, yaw, pitch])

  // 1. плотина с воды бухты (низовой откос + водослив; глаз ~2 м,
  // взгляд почти горизонтален — струи и ковш в одной плоскости кадра)
  await place(-125, 222, 0.08, 0.12)
  await sleep(700)
  await shot(page, 'v55_dam_waterfall')

  // 2. ГЕРОЙ-КАДР «ГЭС СВЕРХУ»: точка над бухтой (статичная камера
  // для снимка): плотина по диагонали, оба водослива со струями и
  // пеной, машинный зал справа, озеро за гребнем
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-104, 17, 236)
    p.yaw = 0.68
    p.pitch = -0.34
    p.hp = 100
  })
  await sleep(700)
  await shot(page, 'v55_crest_view')

  // 2b. с гребня на север: озеро «ТИХОЕ» с воды
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-125, 10.6, 203.2)
    p.yaw = 0.35
    p.pitch = 0.20
    p.hp = 100
  })
  await sleep(700)
  await shot(page, 'v55_crest_lake')

  // 3. машинный зал с ЮЗ-берега бухты: фасад с воротами и
  // окнами-лентами, на крыше — мачта (глаз ниже карниза)
  await place(-101, 242, -0.63, 0.14)
  await sleep(700)
  await shot(page, 'v55_hall')

  // 3b. ИНТЕРЬЕР: из проёма ворот — ОБА агрегата в кадре
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-84, 1.42, 223)
    p.yaw = 0.18
    p.pitch = 0.09
    p.hp = 100
  })
  await sleep(700)
  await shot(page, 'v55_hall_inside')

  // 4. пирс и лодка на озере (с северного берега; настил z 129..140)
  await place(-96, 122, Math.PI + 0.12, 0.05)
  await sleep(700)
  await shot(page, 'v55_pier_lake')

  // 5. с воды озера — берег и лес
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-104, 5.30, 172)
    p.yaw = Math.PI + 0.9
    p.pitch = 0.10
    p.hp = 100
  })
  await sleep(700)
  await shot(page, 'v55_lake_shore')

  // 6. большая карта
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-104, 7, 190)
    g.player.hp = 100
  })
  await page.keyboard.press('m')
  await sleep(1000)
  await shot(page, 'v55_map')
  await page.keyboard.press('m')

  console.log('ошибок страницы:', errs.length, errs.slice(0, 2))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
