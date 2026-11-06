// ============================================================
// v39 «ПРЯМОТА» — ЖИВАЯ дефектовка фиксов (Playwright):
//  1) канатка: встречные кабины РАЗЪЕЗЖАЮТСЯ (снимок у точки
//     встречи d≈110 сразу после старта матча — пары стартуют
//     там), канаты в седлах опоры
//  2) грунтовка карьера: новый сухой путь + бывшее место
//     «дороги по воде» (−307, 9) — чисто
//  3) башня «АРТЕЗИАН» (3 ракурса + дверь + галерея)
//  4) асфальт Р-15/Р-20 (висящие края/изломы — должно исчезнуть)
//  5) 0 ошибок страницы
// Запуск: node scripts/v39_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v39'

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
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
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
  const snap = async n => { await sleep(1600); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // ---- 1. КАНАТКА: встреча кабин у d≈110 (axis(110) ≈ (70,141)) ----
  // пары кабин СТАРТУЮТ на этих позициях — снимаем сразу
  await cam(70, 26, 128, 0.35, -0.12); await snap('01_cable_meet_far')
  await cam(66, 22, 137, 2.6, -0.05); await snap('02_cable_meet_close')
  // ещё одна встреча через время (d≈332: axis(332) = (0, -70))
  await sleep(4000)
  await cam(0, 30, -58, 0.2, -0.1); await snap('03_cable_meet_mid')
  // опора с седлами (башня 2: (59,107))
  await cam(59, 40, 92, 0.3, -0.35); await snap('04_cable_tower_saddles')

  // ---- 2. ГРУНТОВКА: новый сухой западный путь ----
  await cam(-330, 20, 62, Math.PI + 0.3, -0.12); await snap('05_dirt_start')
  await cam(-340, 18, 10, Math.PI / 2 + 0.2, -0.06); await snap('06_dirt_middle')
  await cam(-344, 16, -45, -Math.PI / 2 - 0.4, -0.1); await snap('07_dirt_berme')
  // бывшее место «дороги по воде» (−307,9): теперь там воды нет дороги
  await cam(-307, 14, 9, Math.PI / 2, -0.05); await snap('08_old_water_spot')
  // площадка-разворот на берме
  await cam(-360, 18, -70, -Math.PI / 2 - 0.3, -0.08); await snap('09_gravel_pad')

  // ---- 3. БАШНЯ «АРТЕЗИАН» ----
  await cam(-30, 16, -425, Math.PI, -0.05); await snap('10_tower_north')
  await cam(-115, 20, -360, -Math.PI / 2, -0.05); await snap('11_tower_west')
  await cam(-30, 60, -300, Math.PI, -0.55); await snap('12_tower_top')
  // дверь-арка крупно (вход с юга)
  await cam(-30, 14, -348, 0, -0.02); await snap('13_tower_door')
  // лестница вдоль восточной стены
  await cam(-14, 16, -352, -0.9, -0.05); await snap('14_tower_stairs')

  // ---- 4. АСФАЛЬТ: бывшие проблемные ракурсы ----
  await cam(-470, 30, -140, Math.PI / 2 - 0.5, -0.25); await snap('15_r15_hills')
  await cam(-60, 30, 525, Math.PI, -0.18); await snap('16_r20_ridge')
  await cam(92, 25, 186, -Math.PI / 2 + 0.25, -0.12); await snap('17_r18_slope')

  // ---- 5. Серимент: общая карта ----
  await page.keyboard.press('m'); await sleep(900)
  await page.screenshot({ path: `${OUT}/18_map.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: 18_map')

  console.log('ошибок страницы:', errors.length, errors.slice(0, 5))
  await browser.close()
  return errors.length
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
