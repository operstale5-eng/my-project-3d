// v36: пересъёмка модели «УТЁСА» прямыми планами для VLM-дефектовки
// (вид на пулемёт СНАРУЖИ: тумба+голова на вышке; тренога+ствол у мешков)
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
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 82 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev не отвечает')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // ---- 1. вышка СЗ (-88, 598, пол 16.86): стоим ЗА пулемётом по
  // оси ствола (базовое наведение ~0.905 — СЗ) — ствол по центру
  // кадра, над угловым парапетом; тумба+воротник читаются ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const yaw = 0.905
    pl.pos.set(-88 + Math.sin(yaw) * 1.55, 16.86 + 0.02, 598 + Math.cos(yaw) * 1.55)
    pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = yaw
    pl.pitch = -0.05
    g.update()
  })
  await sleep(700)
  await snap(page, 'v36_tower_model.jpg', 'вышка: «УТЁС» на тумбе, ствол по оси кадра над парапетом')

  // ---- 2. гнездо базы A (30, -159.4): с юго-востока в полугориз, —
  // видно и треногу, и ствол НАД мешками, и короб с лентой ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(30 + 1.35, 26.1, -159.4 + 1.55)
    pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = 30 - pl.pos.x, dz = -159.4 - pl.pos.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.16
    g.update()
  })
  await sleep(700)
  await snap(page, 'v36_nest_model.jpg', 'гнездо «ЩИТА»: тренога, ствол НАД мешками, короб с лентой, ящик')

  // ---- 3. большая карта: ромбы «УТЁСОВ» читаются ----
  await page.keyboard.press('m'); await sleep(900)
  await snap(page, 'v36_map.jpg', 'карта: крупные ромбы огневых точек на вышках ИТК-9 и базе «ЩИТ»')
  await page.keyboard.press('m'); await sleep(300)

  await browser.close()
  console.log('OK')
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
