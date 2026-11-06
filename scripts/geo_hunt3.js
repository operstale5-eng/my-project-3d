// ============================================================
// ДЕФЕКТОВКА v39 — добор: горные трассы + ручные постройки.
//  Р-15 Луговое→Маяк (сухая трасса через холмы)
//  Р-18 Санаторий→Ферма (спуск с холма)
//  Р-20 Тюрьма→Разъезд (гребень южного мыса)
//  Санаторий «СОСНОВЫЙ» (145,192) — главный корпус/дачи
//  Тюрьма ИТК-9 (-60,620) — корпус/вышки
// Запуск: node scripts/geo_hunt3.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/geohunt'

async function setup(page) {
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
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await setup(page)
  await sleep(600)
  const cam = (x, y, z, yaw, pitch) => page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = yaw; pl.pitch = pitch; pl.freeYaw = 0
      g.update()
    }, [x, y, z, yaw, pitch])
  const snap = async n => { await sleep(1500); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // Р-15: Луговое(-180,-160) → Маяк(-768,-135). Середина ~(-474,-147)
  await cam(-470, 30, -140, Math.PI / 2 - 0.5, -0.25); await snap('30_r15_hills')
  await cam(-600, 25, -135, -Math.PI / 2 + 0.3, -0.1); await snap('31_r15_hills2')
  // Р-18: Санаторий(145,192) → Ферма(40,180): середина ~(92,186)
  await cam(92, 25, 186, -Math.PI / 2 + 0.25, -0.12); await snap('32_r18_slope')
  // Р-20: Тюрьма(-60,620) → Разъезд(-60,430): середина (-60,525)
  await cam(-60, 30, 525, Math.PI, -0.18); await snap('33_r20_ridge')
  await cam(-72, 22, 470, -0.4, -0.08); await snap('34_r20_near')
  // Санаторий: корпус с востока (фасад +X)
  await cam(175, 12, 195, -Math.PI / 2, -0.05); await snap('35_sanatorium')
  await cam(138, 12, 170, Math.PI, -0.05); await snap('36_sanatorium_back')
  // Тюрьма: с севера (ворота)
  await cam(-60, 14, 570, Math.PI, -0.06); await snap('37_prison_north')
  // Дачи санатория
  await cam(160, 12, 215, -0.8, -0.05); await snap('38_dacha')

  console.log('ошибок страницы:', errors.length, errors.slice(0, 5))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
