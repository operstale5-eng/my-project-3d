// ============================================================
// v34.1 «ЧИСТЫЕ КЛАВИШИ» — живые проверки хотфикса по репорту
// пользователя («в режиме посмотреть висит буква Z»):
//  1. HUD: крипто-подсказка «C · Z» у стойки УДАЛЕНА (выглядела
//     как висящая обрезанная «Z» в конце строки)
//  2. HUD: панель хоткеев пополнилась «C сесть» (Z лёжа на месте)
//  3. КАРТА: подпись «АЗС» — ПОД красной точкой, крупнее, с тёмной
//     обводкой — пиксель-контроль белого текста в зоне подписи
//  4. Снимки для отчёта + 0 ошибок страницы
// Запуск: node scripts/v341_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawnSync } = require('child_process')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = require('http').get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
// считаем «почти белые» пиксели в прямоугольнике подписи АЗС (python/PIL)
function whitePx(path, x0, y0, x1, y1) {
  const py = [
    'from PIL import Image',
    'import sys',
    'im = Image.open(sys.argv[1]).convert("RGB")',
    `box = im.crop((${x0}, ${y0}, ${x1}, ${y1}))`,
    'px = list(box.getdata())',
    'white = sum(1 for r, g, b in px if r > 215 and g > 215 and b > 215)',
    'print(white)',
  ].join('\n')
  const r = spawnSync('python3', ['-c', py, path], { encoding: 'utf8' })
  return parseInt(String(r.stdout).trim(), 10) || 0
}

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev не отвечает')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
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
  check('матч поднят, десант', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const pl = g.player
    pl.pos.set(465, 0, 132); pl.vel.set(0, 0, 0); pl.grounded = true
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
  await sleep(900)

  // 1-2. HUD-текст
  const dom = await page.evaluate(() => document.body.innerText)
  check('HUD: крипто-«C · Z» удалена', !dom.includes('C · Z'))
  check('HUD: в панели появился «C сесть»', dom.includes('C сесть'))
  check('HUD: «Z лёжа» на месте (клавиша-подсказка)', dom.includes('Z лёжа'))
  await page.screenshot({ path: '/home/z/my-project/download/v341_hud.jpg', type: 'jpeg', quality: 80, clip: { x: 0, y: 540, width: 1280, height: 180 } })
  console.log('снимок: v341_hud.jpg')

  // 3. карта: подпись АЗС под точкой с обводкой
  await page.keyboard.press('m'); await sleep(900)
  await page.screenshot({ path: '/tmp/v341_map_full.jpg', type: 'jpeg', quality: 88 })
  // зона подписи: точка АЗС на экране ≈ (827, 447); подпись y 452..470, x 807..847
  const wTxt = whitePx('/tmp/v341_map_full.jpg', 800, 452, 854, 471)
  const wAbove = whitePx('/tmp/v341_map_full.jpg', 800, 430, 854, 449)
  check('карта: под точкой АЗС появился белый текст (пиксели)', wTxt >= 25, `белых ${wTxt} ниже точки, ${wAbove} выше (надпись сместилась вниз)`)
  await page.screenshot({ path: '/tmp/v341_map_azs.jpg', type: 'jpeg', quality: 92, clip: { x: 747, y: 377, width: 160, height: 140 } })
  require('fs').copyFileSync('/tmp/v341_map_azs.jpg', '/home/z/my-project/download/v341_map_azs.jpg')
  console.log('снимок: v341_map_azs.jpg (зона АЗС)')
  await page.keyboard.press('m'); await sleep(300)

  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  const fails = results.filter(r => !r.ok).length
  console.log(`\nИТОГ: ${results.length - fails}/${results.length}`)
  await browser.close()
  process.exit(fails ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
