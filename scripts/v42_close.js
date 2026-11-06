// ============================================================
// v42_close.js — прицельные наземные пересъёмы подозрительных
// мест по итогам сеточного облёта + VLM. Viewmodel гасится
// через scale 0 (игра возвращает visible, но масштаб не трогает).
// Запуск: node scripts/v42_close.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v42c'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

// [имя, x, y, z, tx, ty, tz] — камера и цель (y абсолютный)
const SHOTS = [
  // ВОЕННАЯ БАЗА: здания на дороге? дорога в поле?
  ['base_road_e', 100, 30, -60, 20, 26, -120],
  ['base_road_w', -40, 30, -100, 60, 26, -140],
  ['base_north', 60, 40, -240, 60, 26, -140],
  // ЛУГОВОЕ: жёлтая площадка на перекрёстке + шов вдоль дороги
  ['lugovoe_cross', -180, 24, -140, -180, 16, -180],
  ['lugovoe_road', -150, 22, -130, -220, 16, -190],
  // ВЕТРОПАРК: столбы ЛЭП на дороге, ветряк у воды
  ['wind_llep', 40, 28, -480, 40, 14, -555],
  ['wind_turb_water', 60, 26, -520, 90, 14, -590],
  ['wind_road', 0, 26, -540, 60, 13, -560],
  // АЭРОДРОМ: здание в воде? ВПП к воде? мост к Портy
  ['air_building_water', 620, 24, -80, 660, 10, -80],
  ['air_strip_end', 560, 26, -160, 560, 12, -207],
  ['air_bridge', 640, 30, 0, 700, 8, 40],
  // g21 (-140,140): дорога по озеру? сходящиеся дороги
  ['lake_road', -140, 30, 140, -180, 20, 180],
  ['roads_star', -120, 34, 120, -160, 22, 160],
  // КАМЕНКА: дорога в воду на пляже
  ['kamenka_beach', -500, 18, 440, -540, 8, 470],
  // ДУБКИ: мост-обрыв + дорога в траве + прозрачный треугольник
  ['dubki_bridge', 430, 22, -380, 430, 8, -430],
  ['dubki_road_end', 470, 24, -400, 520, 12, -430],
  // ПОРТ: жёлтая рама + судно на суше
  ['port_gantry', 520, 20, 120, 545, 6, 100],
  ['port_ship_land', 560, 22, 80, 585, 6, 105],
  // ОБСЕРВАТОРИЯ: провода сквозь деревья + стык дороги у протоки
  ['obs_wires', -150, 32, -400, -180, 17, -430],
  ['obs_road_gap', -170, 26, -380, -220, 14, -420],
  // ЖЕЛЕЗНОГОРСК: z-fighting перекрёсток + столб на дороге + дорога над водой
  ['zhe_crossroad', 350, 30, 350, 350, 12, 380],
  ['zhe_road_water', 400, 26, 330, 450, 12, 300],
  // ПРИМОРСК: столб на перекрёстке + стык моста
  ['prim_crossroad', -430, 26, -380, -430, 10, -340],
  ['prim_bridge', -400, 22, -420, -450, 8, -460],
  // АРТЕЗИАН: дом на тропе + ветряк завален + провода в земле
  ['art_house_path', -30, 26, -340, -30, 12, -380],
  ['art_wires', -60, 24, -330, -100, 13, -360],
  // ПИЛОРАМА: мост без опор + сараи
  ['pil_bridge', -350, 22, 140, -300, 10, 170],
  ['pil_sheds', -390, 22, 110, -380, 14, 130],
  // g24 (700,140): плавающий объект вдали от берега
  ['float_obj', 700, 30, 140, 760, 0, 160],
  // вода на уровне глаз (муар?) — два берега
  ['water_eye_1', -520, 10, 470, -600, 0, 500],
  ['water_eye_2', 640, 12, 30, 740, 0, 60],
]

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
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    // viewmodel: масштаб 0 — игра вернёт visible=true, но меш останется нулевым
    g.player.viewModel.scale.set(0, 0, 0)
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
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(600)

  await page.evaluate(() => {
    window.__camWatch = null
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g = window.__gameRef.current
      if (!w || !g) return
      const pl = g.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0)
    }, 33)
  })

  for (const [name, cx, cy, cz, tx, ty, tz] of SHOTS) {
    await page.evaluate(([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88 })
    console.log('снимок: ' + name)
  }

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
