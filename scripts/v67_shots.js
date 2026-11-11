// v67_shots.js — визуальный аудит v67 «СЕТЬ»: ЗИПЛАЙН-СЕТЬ ИЗ 5 ТРОСОВ:
//  1. hub      — МЕТЕО-башня: ДВЕ консоли-анкера (крест креплений),
//                щит-указатель двух линий на палубе
//  2. bay      — трасса «МАГИСТРАЛЬ» с крыши ВЫСОТКИ: трос через
//                восточный залив к ЧАСОВНЕ (вымпелы читаются)
//  3. ride     — POV в езде по «МАГИСТРАЛИ» над заливом (тележка
//                в кадре, вода под ногами)
//  4. anchor_v — анкер-мачта на крыше ВЫСОТКИ (парапет/кран в
//                кадре, щит «→ ЧАСОВНЯ 393 М»)
//  5. finish_s — финиш «СЕВЕР» у РУИН: приёмные столбы, брус,
//                щит, скамейка/поленница
//  6. anchor_t3— анкер «СЕВЕР» на кольце Т3 ВЕТРОПАРКА (ротор
//                рядом, щиток на периле)
//  7. cabin_f  — анкер «ФАКЕЛ» на парапете кабины (свес кровли,
//                щиток на столе-карте)
//  8. finish_v — финиш «ВЁСНА» у линейки лагеря (флагшток рядом)
//  9. map      — миникарта: сеть из 5 коралловых линий с именами
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = 'download/v67'
fs.mkdirSync(DIR, { recursive: true })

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
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(-254, 32.5, -285.5)
  })
  await sleep(2000)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  const look = async (name, px, py, pz, tx, ty, tz, pitch, wait = 2600) => {
    await page.evaluate(([px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
    }, [px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `${DIR}/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. МЕТЕО-хаб: с палубы на ствол — обе консоли (ВЁСНА СЗ, СТРЕЛА В)
  await look('v67_hub', -253.4, 32.6, -284.2, -254.6, 33.4, -286.0, 0.02)
  // 2. Трасса МАГИСТРАЛИ с крыши ВЫСОТКИ: трос через залив
  await look('v67_bay', 487.3, 100.6, 422.8, 440.0, 55.0, 265.0, -0.30)
  // 3. POV езды по МАГИСТРАЛИ над заливом (t≈0.55): тележка в кадре
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(487.3, 100.52, 422.6)
    p.vel.set(0, 0, 0); p.grounded = true; p.state = 'ground'
    p.driving = false; p.chutePhase = 'none'; p.hp = 100
    g.update()
    g.interact()
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let f = 0; f < 120 && g.zipline.riding; f++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  await sleep(2600)
  await page.screenshot({ path: `${DIR}/v67_ride.jpg`, quality: 82, type: 'jpeg' })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v67_ride')
  await page.evaluate(() => { const g = window.__gameRef.current; g.zipline.exit(g.player); g.player.hp = 100 })

  // 4. Анкер-мачта на крыше ВЫСОТКИ (щит у мачты)
  await look('v67_anchor_v', 484.6, 100.6, 424.0, 487.9, 101.8, 421.8, -0.04)
  // 5. Финиш СЕВЕР у РУИН (столбы/брус/щит)
  await look('v67_finish_s', -181.5, 12.6, -572.5, -185.5, 13.4, -575.0, 0.0)
  // 6. Анкер СЕВЕР на кольце Т3 (щиток на периле, ротор рядом)
  await look('v67_anchor_t3', 39.0, 39.5, -546.5, 36.7, 41.0, -548.2, 0.10)
  // 7. Анкер ФАКЕЛ на парапете кабины (свес кровли, щиток на столе)
  await look('v67_cabin_f', 495.8, 25.6, -233.8, 498.6, 26.6, -235.4, -0.02)
  // 8. Финиш ВЁСНА у линейки лагеря
  await look('v67_finish_v', -302.5, 22.6, -187.5, -306.2, 23.4, -190.2, 0.0)

  // 9. Миникарта: открыть большую карту (клавиша M?) — снимок DOM
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.player.hp = 100
  })
  await page.keyboard.press('m')
  await sleep(1500)
  await page.screenshot({ path: `${DIR}/v67_map.jpg`, quality: 82, type: 'jpeg' })
  console.log('shot: v67_map')

  await browser.close()
  console.log('DONE')
}
main().catch(e => { console.error(e); process.exit(1) })
