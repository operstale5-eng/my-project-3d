// ============================================================
// ОХОТА НА «Z» v3: миникарта в наблюдателе при гибели У АЗС.
// Гипотеза: малая миникарта (окно 320 м) центрируется на мёртвом
// игроке; если игрок погиб у АЗС «Галоген» (465,172), красная
// точка с белой надписью «АЗС» попадает в центр круга карты —
// средняя кириллическая «З» на зуме читается как латинская Z.
// Снимаем: гибель у АЗС → наблюдатель → миникарта крупно.
// Запуск: node scripts/z_hunt2.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const PORT_URL = 'http://localhost:3000'
const OUT = '/tmp/zhunt'
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
async function main() {
  if (await httpGet(PORT_URL) !== 200) throw new Error('dev не отвечает')
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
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
  // телепорт к АЗС (стой на дороге у заправки), отключить лишнее
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__realTakeDamage = g.player.takeDamage
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const pl = g.player
    pl.pos.set(465, 0, 172); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0.6
    g.update()
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(1200)
  // подождать ботов на земле (для наблюдателя)
  let grounded = 0
  for (let i = 0; i < 220; i++) {
    grounded = await page.evaluate(() => window.__gameRef.current.bots.bots
      .filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)).length)
    if (grounded >= 5) break
    await sleep(1000)
  }
  console.log('ботов на земле:', grounded)
  // гибель на месте у АЗС
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = window.__realTakeDamage
    g.player.hp = 0
    g.player.takeDamage(9999)
    g.endMatch(false)
  })
  await sleep(1800)
  await page.evaluate(() => {
    const bs = [...document.querySelectorAll('button')]
    const b = bs.find(x => (x.textContent ?? '').includes('НАБЛЮДАТЬ'))
    if (b) b.click(); else window.__gameRef.current.startSpectate()
  })
  await sleep(1500)
  const spec = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { spectating: g.spectating, name: g.spectateBot?.name ?? null, px: g.player.pos.x, pz: g.player.pos.z }
  })
  console.log('наблюдатель:', JSON.stringify(spec))
  await page.screenshot({ path: `${OUT}/07_spectate_azs.jpg`, type: 'jpeg', quality: 80 })
  console.log('снимок: 07_spectate_azs.jpg')
  // крупно миникарта (нижне-правый угол)
  const im = await import('fs')
  await browser.close()
  // кроп сделаем после скриншота из python (ниже отдельной командой)
  console.log('ошибок:', errors.length, errors.slice(0, 3))
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
