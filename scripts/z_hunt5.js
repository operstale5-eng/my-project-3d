// ============================================================
// ОХОТА НА «Z» v5: оставшиеся режимы просмотра.
//  TAB-инвентарь · бинокль «ЗЕНИТ» · пулемёт «УТЁС» (v36) ·
//  пикап «БАРС» (v35) · ПНВ день/ночь (v38) · снайп. прицел.
// Каждый режим: скриншот + дамп innerText. Без .snap-hide —
// ничего не прячем.
// Запуск: node scripts/z_hunt5.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/zhunt'

async function land(page) {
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
}
const snap = page => name => page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 84 })
  .then(() => console.log('снимок: ' + name))
const dump = page => async name => {
  const t = await page.evaluate(() => document.body.innerText)
  fs.writeFileSync(`${OUT}/text_${name}.txt`, t)
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await land(page)
  const s = snap(page), d = dump(page)

  // ---------- 1. TAB-инвентарь ----------
  await page.keyboard.press('Tab'); await sleep(900)
  await s('13_tab'); await d('13_tab')
  await page.keyboard.press('Tab'); await sleep(300)

  // ---------- 2. бинокль «ЗЕНИТ-10» (v25) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.slots[0] = { weaponId: 'binoc', mag: 0, att: [] }
    g.player.switchSlot(0)
    g.player.ads = true
    g.update()
  })
  await sleep(900)
  await s('14_binoc'); await d('14_binoc')
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.ads = false; g.update() })

  // ---------- 3. снайперский прицел (ПСО-4 4x) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.slots[0] = { weaponId: 'kar98', mag: 5, att: ['scope4x'] }
    g.player.switchSlot(0)
    g.player.ads = true
    g.update()
  })
  await sleep(900)
  await s('19_scope'); await d('19_scope')
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.ads = false; g.update() })

  // ---------- 4. пулемёт «УТЁС» (v36) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-88 + 1.1, 16.86 + 0.02, 598 + 0.3)
    pl.vel.set(0, 0, 0); pl.grounded = true
    pl.pitch = 0
    g.update()
    g.interact()
    g.update()
  })
  await sleep(900)
  await s('15_turret'); await d('15_turret')
  const turretState = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { manning: g.player.manning }
  })
  console.log('пулемёт:', JSON.stringify(turretState))
  await page.evaluate(() => {
    const g = window.__gameRef.current
    if (g.player.manning) { g.interact(); g.update() }
  })
  await sleep(300)

  // ---------- 5. пикап «БАРС» (v35) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && Math.abs(x.pos.x + 54) < 6 && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x + Math.sin(v.yaw) * 1.5, v.pos.y + 0.1, v.pos.z + Math.cos(v.yaw) * 1.5)
    pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = v.yaw; pl.pitch = 0
    g.vehicles.enter(v, pl)
    g.update()
  })
  await sleep(900)
  await s('16_vehicle'); await d('16_vehicle')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.occupied)
    if (v && g.player.driving) g.vehicles.exitPlayer(v, g.player)
    g.update()
  })
  await sleep(300)

  // ---------- 6. ПНВ день (v38) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.pnv = true
    g.player.inv.pnvCharge = 90
    const label = g.toggleNV()
    g.update()
    return label
  })
  await sleep(1200)
  await s('17_nv_day'); await d('17_nv_day')

  // ---------- 7. ПНВ ночь ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 460
    g.update()
  })
  await sleep(2000)
  await s('18_nv_night'); await d('18_nv_night')

  console.log('ошибок страницы:', errors.length, errors.slice(0, 4))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
