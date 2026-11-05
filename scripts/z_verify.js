// Проверка хотфикса v34.1 «ЧИСТЫЕ КЛАВИШИ»:
//  A. HUD: нет «C · Z» у стойки; в панели есть «C сесть» и «Z лёжа»
//  B. Карта: подпись «АЗС» под точкой, с обводкой, читается
//  C. DOM-текст не содержит висящих «C · Z»
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 150)))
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
  await sleep(1000)
  const dom = await page.evaluate(() => document.body.innerText)
  const hasOld = dom.includes('C · Z')
  const hasC = dom.includes('C сесть')
  const hasZ = dom.includes('Z лёжа')
  console.log(`A. HUD-текст: «C · Z»=${hasOld ? 'ОСТАЛСЯ (плохо)' : 'нет (ок)'}, «C сесть»=${hasC ? 'есть' : 'НЕТ (плохо)'}, «Z лёжа»=${hasZ ? 'есть' : 'НЕТ (плохо)'}`)
  // скриншот HUD (низ кадра) — панель хоткеев + стойка
  await page.screenshot({ path: '/tmp/zhunt/hud_bottom.jpg', type: 'jpeg', quality: 84, clip: { x: 0, y: 560, width: 1280, height: 160 } })
  console.log('снимок hud_bottom.jpg')
  // большая карта — зона АЗС
  await page.keyboard.press('m'); await sleep(900)
  await page.screenshot({ path: '/tmp/zhunt/map_azs_new.jpg', type: 'jpeg', quality: 84 })
  console.log('снимок map_azs_new.jpg')
  await page.keyboard.press('m'); await sleep(300)
  console.log('ошибок:', errs.length, errs.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
