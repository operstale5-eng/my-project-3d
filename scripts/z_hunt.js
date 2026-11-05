// ============================================================
// ОХОТА НА «Z» v2: два чистых прохода.
//  Проход A: живой игрок — день, карта (M), пауза (ESC)
//  Проход B: смерть → «НАБЛЮДАТЬ ЗА МАТЧЕМ» → наблюдатель,
//            наблюдатель+карта, ночь
// Каждый режим: скриншот + дамп document.body.innerText
// (латинская Z в HUD-текстах видна в дампе сразу; canvas-надписи
// ловит VLM по скриншотам).
// Запуск: node scripts/z_hunt.js  (dev уже поднят на 3000)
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
async function landAndSetup(page) {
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__realTakeDamage = g.player.takeDamage
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false
    g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 60
    if (g.flashlight) g.toggleFlashlight()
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
const snap = page => name => page.screenshot({ path: `${OUT}/${name}`, type: 'jpeg', quality: 80 })
  .then(() => console.log('снимок: ' + name))
const dumpText = page => async name => {
  const t = await page.evaluate(() => document.body.innerText)
  fs.writeFileSync(`${OUT}/text_${name}.txt`, t)
  console.log(`дамп текста: text_${name}.txt (${t.length} знаков)`)
}

async function main() {
  if (await httpGet(PORT_URL) !== 200) throw new Error('dev-сервер не отвечает на 3000')
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []

  // ---------- Проход A: живой игрок ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push('A:' + String(e).slice(0, 150)))
    await landAndSetup(page)
    await sleep(800)
    const s = snap(page), d = dumpText(page)
    await s('01_ground_day.jpg'); await d('01_ground_day')
    await page.keyboard.press('m'); await sleep(700)
    await s('02_map.jpg'); await d('02_map')
    await page.keyboard.press('m'); await sleep(400)
    await page.keyboard.press('Escape'); await sleep(700)
    await s('03_pause.jpg'); await d('03_pause')
    await page.close()
  }

  // ---------- Проход B: смерть → наблюдатель → ночь ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push('B:' + String(e).slice(0, 150)))
    await landAndSetup(page)
    await sleep(800)
    const s = snap(page), d = dumpText(page)
    // ждём, пока бот-кандидаты наблюдателя коснутся земли (самолёт развозит их)
    let grounded = 0
    for (let i = 0; i < 220; i++) {
      grounded = await page.evaluate(() => window.__gameRef.current.bots.bots
        .filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)).length)
      if (grounded >= 5) break
      await sleep(1000)
    }
    console.log('ботов на земле:', grounded)
    const st1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = window.__realTakeDamage
      g.player.hp = 0
      g.player.takeDamage(9999)
      g.endMatch(false)
      return { phase: g.phase, state: g.player.state }
    })
    console.log('после «смерти»:', JSON.stringify(st1))
    await sleep(1800)
    // кнопку жмём напрямую через DOM (getByRole не видит её в a11y-дереве)
    const btn = await page.evaluate(() => {
      const bs = [...document.querySelectorAll('button')]
      const b = bs.find(x => (x.textContent ?? '').includes('НАБЛЮДАТЬ'))
      if (b) { b.click(); return 'clicked' }
      window.__gameRef.current.startSpectate()
      return 'fallback'
    })
    console.log('наблюдатель:', btn)
    await sleep(1500)
    const spec = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { spectating: g.spectating, name: g.spectateBot?.name ?? null }
    })
    console.log('проверка наблюдателя:', JSON.stringify(spec))
    await s('04_spectate.jpg'); await d('04_spectate')
    await page.keyboard.press('m'); await sleep(700)
    await s('05_spectate_map.jpg'); await d('05_spectate_map')
    await page.keyboard.press('m'); await sleep(400)
    // ночь: возвращаем «живой» вид и переносим время в глубокую ночь v33
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.spectating = false; g.spectateBot = null
      g.phase = 'live'; g.matchTime = 460
      const pl = g.player
      pl.alive = true; pl.state = 'ground'
      pl.pos.set(0, 0, 0); pl.vel.set(0, 0, 0); pl.grounded = true
      g.update()
    })
    await sleep(2500)
    await s('06_night.jpg'); await d('06_night')
    await page.close()
  }
  console.log('ошибок страницы:', errors.length, errors.slice(0, 4))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
