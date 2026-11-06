// ============================================================
// ДЕФЕКТОВКА ГЕОМЕТРИИ v39 — точечные кадры:
//  1) ДВЕРИ домов крупным планом (позиции из world.towns)
//  2) ЦЕРКОВЬ (-30,-360) с севера/запада/сверху
//  3) СЕРПАНТИН карьера (QUARRY -455,-75) изнутри котлована
//  4) ЛУГОВОЕ (-180,-160) — деревня на склоне
// Камера смотрит в направлении (-sin yaw, -cos yaw).
// Запуск: node scripts/geo_hunt2.js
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

  // ---- 1. ДВЕРИ: встаём напротив дверного фасада каждого дома Лугового ----
  // doorSide: 0=север(-d/2), 1=восток(+w/2), 2=юг(+d/2), 3=запад(-w/2)
  const doorShots = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(t => t.name.includes('ЛУГОВОЕ'))
    if (!t) return []
    return t.buildings.filter(b => ['house', 'twostory'].includes(b.type)).slice(0, 4).map(b => ({
      cx: b.cx, cz: b.cz, w: b.w, d: b.d, h: b.h, doorSide: b.doorSide, type: b.type,
    }))
  })
  console.log('домов Лугового для съёмки:', doorShots.length)
  let i = 0
  for (const b of doorShots) {
    // камера в 8 м от центра перпендикулярно дверной стене
    const dist = 9
    let x = b.cx, z = b.cz, yaw = 0
    if (b.doorSide === 0) { z = b.cz - b.d / 2 - dist; yaw = 0 }        // дверь на север(-z): камера севернее, смотрим на юг(+z) → yaw=π... (смотрим -sin,-cos)
    if (b.doorSide === 0) yaw = Math.PI                                  // взгляд +z
    if (b.doorSide === 2) { z = b.cz + b.d / 2 + dist; yaw = 0 }         // дверь на юг: камера южнее, смотрим на север(-z) → yaw=0
    if (b.doorSide === 1) { x = b.cx + b.w / 2 + dist; yaw = Math.PI / 2 } // дверь на восток(+x): камера вост., смотрим −x → yaw=π/2 (взгляд (-1,0))
    if (b.doorSide === 3) { x = b.cx - b.w / 2 - dist; yaw = -Math.PI / 2 } // дверь на запад: камера зап., взгляд +x → yaw=-π/2 (взгляд (1,0))
    await cam(x, 20, z, yaw, -0.08)
    await snap(`20_door_lug_${i}_side${b.doorSide}_${b.type}`)
    i++
  }

  // ---- 2. ЦЕРКОВЬ (-30,-360): с севера, запада, сверху ----
  await cam(-30, 16, -425, Math.PI, -0.05); await snap('21_church_from_north')
  await cam(-115, 20, -360, -Math.PI / 2, -0.05); await snap('22_church_from_west')
  await cam(-30, 60, -300, Math.PI, -0.55); await snap('23_church_from_top')
  await cam(-30, 14, -405, Math.PI, 0.02); await snap('24_church_belltower')

  // ---- 3. СЕРПАНТИН: из котлована смотрим на стенку уступа с дорогой ----
  await cam(-455, 5, -75 + 60, Math.PI + 0.5, -0.1); await snap('25_spiral_inside')
  await cam(-455, 25, -75 - 130, 0.2, -0.5); await snap('26_spiral_rim')
  await cam(-350, 16, -70, -1.2, -0.05); await snap('27_spiral_entry')

  // ---- 4. Каменка: улица с домами ----
  await cam(-520, 14, 420, Math.PI, -0.03); await snap('28_kamenka_street')
  await cam(-480, 14, 480, Math.PI / 2 + 0.4, -0.03); await snap('29_kamenka_side')

  console.log('ошибок страницы:', errors.length, errors.slice(0, 5))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
