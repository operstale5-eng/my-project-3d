// v62_shots.js: скриншоты v62 «РАССЫПКА» + «ФАКЕЛ» + «ПОЛИГОН» для README.
// Паттерн v61_shots: логика на полной скорости (debugSkipRender),
// рендер включаем на миг снимка; наведение — по базису камеры игры
// (yaw = atan2(-dx, -dz)). Плюс снимок КАРТЫ (клавиша М) — там
// пиктограмма-башенка ФАКЕЛ с алой искрой.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const fs = require('fs')

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(505, window.__terr(505, -212) + 0.1, -212)
    p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 400 // день — вышка на свету
  })
  await sleep(900)
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  const aim = (px, pz, tx, tz, pitch) => {
    const dx = tx - px, dz = tz - pz
    return { yaw: Math.atan2(-dx, -dz), pitch }
  }

  // 1. ВЫШКА «ФАКЕЛ» с юга (весь силуэт: ноги, марши, кабина, крыша)
  {
    const a = aim(505, -212, 505, -235, 0.35)
    await page.evaluate(a => {
      const g = window.__gameRef.current, p = g.player
      p.yaw = a.yaw; p.pitch = a.pitch
      g.debugSkipRender = false
    }, a)
    await sleep(2400)
    await page.screenshot({ path: 'download/v62/v62_fakel.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 1: fakel tower')
  }

  // 2. Из кабины вниз на юг (марш 2, площадка, костёр) — вид дозорного
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(496, 25.16, -235)
      p.yaw = Math.PI / 2; p.pitch = -0.5 // взгляд на юг-вниз
      g.debugSkipRender = false
    })
    await sleep(2400)
    await page.screenshot({ path: 'download/v62/v62_fakel_cab.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 2: cab view')
  }

  // 3. ПОЛИГОН «ЗАРНИЦА» с севера (щит, мешки, мишени, флагшток)
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(133, window.__terr(133, 457) + 0.1, 457)
      p.yaw = Math.PI; p.pitch = -0.02 // на юг вдоль рубежа
      g.debugSkipRender = false
    })
    await sleep(2400)
    await page.screenshot({ path: 'download/v62/v62_poligon.jpg', quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot 3: poligon')
  }

  // 4. КАРТА (М): пиктограмма ФАКЕЛ на восточной бухте
  {
    await page.keyboard.press('m')
    await sleep(800)
    await page.screenshot({ path: 'download/v62/v62_map.jpg', quality: 82, type: 'jpeg' })
    console.log('shot 4: map')
  }

  const sizes = fs.readdirSync('download/v62').map(f => f + ' ' + Math.round(fs.statSync('download/v62/' + f).size / 1024) + 'KB')
  console.log(sizes.join('\n'))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
