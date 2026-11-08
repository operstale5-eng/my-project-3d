// ============================================================
// v54_shots.js — чистые скриншоты промысла «ВЫМПЕЛ»:
//  1. вышка с юга (полный вид + лестница-змейка)
//  2. качалка-насос крупно
//  3. факел ночью с воды бухты
//  4. большая карта: ВЫМПЕЛ + жёлтый ромб аирдропа
// Запуск: node scripts/v54_shots.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v54'
fs.mkdirSync(DIR, { recursive: true })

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
    g.debugSkipRender = false
    g.player.hp = 100
  })

  // ---- 1. ВЫШКА с юго-запада (дневной вид) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(38, window.__terr(38, 386) + 0.02, 386)
    p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
    p.yaw = -0.65; p.pitch = 0.5
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 8; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(900)
  await page.screenshot({ path: DIR + '/v54_derrick.jpg' })

  // ---- 2. КАЧАЛКА крупно (северо-восточная) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(86, window.__terr(86, 392) + 0.02, 392)
    p.vel.set(0, 0, 0)
    p.yaw = 0.35; p.pitch = 0.25
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 8; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(900)
  await page.screenshot({ path: DIR + '/v54_jack.jpg' })

  // ---- 3. ФАКЕЛ ночью, с воды бухты (взгляд на юго-запад) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.matchTime = 505   // глубокая ночь
    p.pos.set(103, 0.2, 362)   // у кромки воды, восточнее промысла
    p.vel.set(0, 0, 0)
    p.yaw = 1.02; p.pitch = 0.3   // факел (60,334): курс на юго-запад
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 10; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(1100)
  await page.screenshot({ path: DIR + '/v54_flare_night.jpg' })

  // ---- 4. КАРТА: аирдроп (маркер) + ВЫМПЕЛ ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 60   // день (для читаемости карты)
    g.zone.phaseIndex = 3   // триггер аирдропа
    g.airdropDone = false
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.5
    for (let i = 0; i < 1600 && !(g.airdrop && g.airdrop.landed); i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    // поставим игрока на промысел — маркер рядом с иконкой ВЫМПЕЛ
    g.player.pos.set(60, 8.32, 360)
  })
  await sleep(500)
  await page.keyboard.press('KeyM')
  await sleep(1000)
  await page.screenshot({ path: DIR + '/v54_map.jpg' })
  await page.keyboard.press('Escape')

  console.log('errors:', errs.length ? errs.slice(0, 3) : 'none')
  console.log('airdrop:', await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.airdrop ? `(${g.airdrop.pos.x.toFixed(0)}, ${g.airdrop.pos.z.toFixed(0)}) landed=${g.airdrop.landed}` : 'none'
  }))
  await browser.close()
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
