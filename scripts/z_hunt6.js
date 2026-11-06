// ============================================================
// ОХОТА НА «Z» v6: экраны полёта и транспорта-хода.
//  вид из САМОЛЁТА · свободное падение · парашют ·
//  канатка «ЗАРЯ» (v28) · подземный ход (v34, тьма/фонарь)
// Запуск: node scripts/z_hunt6.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/zhunt'

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []

  // ---------- Проход A: самолёт → падение → парашют ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push('A:' + String(e).slice(0, 150)))
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
      await sleep(400)
    }
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.weather.foggy = false; g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      g.matchTime = 60
    })
    await sleep(2500)
    await page.screenshot({ path: `${OUT}/20_plane.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 20_plane')
    fs.writeFileSync(`${OUT}/text_20_plane.txt`, await page.evaluate(() => document.body.innerText))
    // прыжок: свободное падение
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    await sleep(1600)
    await page.screenshot({ path: `${OUT}/21_freefall.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 21_freefall')
    fs.writeFileSync(`${OUT}/text_21_freefall.txt`, await page.evaluate(() => document.body.innerText))
    await page.evaluate(() => { window.__gameRef.current.player.openParachute() })
    await sleep(1800)
    await page.screenshot({ path: `${OUT}/22_parachute.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 22_parachute')
    fs.writeFileSync(`${OUT}/text_22_parachute.txt`, await page.evaluate(() => document.body.innerText))
    await page.close()
  }

  // ---------- Проход B: канатка + подземный ход ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push('B:' + String(e).slice(0, 150)))
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
      await sleep(400)
    }
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 250; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.weather.foggy = false; g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      g.matchTime = 60
    })
    // канатка: ждём кабину у нижней станции (105, 245)
    let boarded = false
    for (let i = 0; i < 120 && !boarded; i++) {
      boarded = await page.evaluate(() => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(105, 12, 245); pl.vel.set(0, 0, 0); pl.grounded = true
        g.update()
        const cab = g.cable.cabinNear(pl.pos)
        if (!cab) return false
        return g.cable.board(cab, pl)
      })
      if (!boarded) await sleep(500)
    }
    console.log('канатка:', boarded)
    await sleep(3500)
    await page.screenshot({ path: `${OUT}/23_cablecar.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 23_cablecar')
    fs.writeFileSync(`${OUT}/text_23_cablecar.txt`, await page.evaluate(() => document.body.innerText))
    // выйти из кабины
    await page.evaluate(() => {
      const g = window.__gameRef.current
      if (g.cable.riding) g.cable.exit(g.player)
      g.update()
    })
    await sleep(400)
    // подземный ход: телепорт в середину хода (тьма)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-64, 3.05, 665); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      g.update()
    })
    await sleep(1500)
    await page.screenshot({ path: `${OUT}/24_tunnel_dark.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 24_tunnel_dark')
    fs.writeFileSync(`${OUT}/text_24_tunnel.txt`, await page.evaluate(() => document.body.innerText))
    // фонарь
    await page.keyboard.press('l'); await sleep(1200)
    await page.screenshot({ path: `${OUT}/25_tunnel_light.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 25_tunnel_light')
    await page.close()
  }

  console.log('ошибок страницы:', errors.length, errors.slice(0, 4))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
