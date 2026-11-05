// ============================================================
// v38 «СОВА»: перъём ночного скриншота после фиксов HUD
// (плёнка z-[5] под панелями, подложка панели, контраст прицела).
// Запуск: bun scripts/v38_reshoot.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))

function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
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
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
    // ночь, взгляд на тёмный склон к северу от храма, ПНВ включён
    g.matchTime = 460
    g.player.pos.set(-30, 13.8, -330); g.player.vel.set(0, 0, 0)
    g.player.yaw = Math.PI; g.player.pitch = 0.03
    g.player.inv.pnv = true
    g.player.inv.pnvCharge = 89
    g.toggleNV()
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v38_night_on.jpg', type: 'jpeg', quality: 78 })
  console.log('снимок: v38_night_on.jpg (пересъёмка с фиксом HUD)')
  // прицел должен быть видим — тряска spreadNow ни при чём, просто
  // убедимся, что ошибок нет
  await browser.close()
  console.log(errors.length === 0 ? '0 ошибок страницы' : `ОШИБКИ: ${errors.join(' | ')}`)
  process.exit(errors.length === 0 ? 0 : 1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(1) })
