// ============================================================
// v43_live.js — живая проверка v43:
//  1. Ворота базы на транзите Р-3 (у Дубковского моста):
//     вид с моста на восточные ворота + южные ворота + вид изнутри
//  2. Чистота полотна (бывшие ячейки «травы поверх трассы»):
//     Р-9 у Порта, Р-3 спуск к базе, Р-13 у Центрального
//  3. Животные: стадо оленей пасётся (анимация), олени в бегстве
//     (галоп), заяц (кормление и бегство зигзагом)
// Запуск: node scripts/v43_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v43'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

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

async function camShot(page, name, cx, cy, cz, tx, ty, tz, wait = 900) {
  await page.evaluate(([cx, cy, cz, tx, ty, tz]) => {
    const dx = tx - cx, dz = tz - cz
    const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
    const yaw = Math.atan2(-dx, -dz)
    window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
    window.__gameRef.current.update()
  }, [cx, cy, cz, tx, ty, tz])
  await sleep(wait)
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: ' + name)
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

  // ---------- 1. ВОРОТА БАЗЫ НА Р-3 (транзит) ----------
  // с моста/спуска на восточные ворота (155,-155): дорога Р-3 идёт с ЮЗ
  await camShot(page, 'r3_gate_e_bridge', 205, 16, -205, 130, 24, -130, 1200)
  // ближе к воротам, вдоль дороги
  await camShot(page, 'r3_gate_e_close', 185, 14, -185, 128, 24, -128, 1200)
  // южные ворота (45,-45) — вид с северо-востока вдоль Р-3
  await camShot(page, 'r3_gate_s', 95, 34, -95, 45, 25, -45, 1200)
  // изнутри базы: дорога уходит в южные ворота
  await camShot(page, 'r3_gate_s_inside', 70, 30, -70, 45, 25, -45, 1200)

  // ---------- 2. ЧИСТОТА ПОЛОТНА ----------
  // Р-9 у Порта (бывш. ячейки 520-540,40-60)
  await camShot(page, 'road_clean_r9', 540, 10, 70, 515, 8, 25, 1200)
  // Р-13 у Центрального (насыпь)
  await camShot(page, 'road_clean_r13', 25, 28, 8, 0, 23, 0, 1200)
  // Р-3 спуск от моста к базе
  await camShot(page, 'road_clean_r3', 225, 18, -225, 175, 22, -175, 1200)

  // ---------- 3. ЖИВОТНЫЕ ----------
  // стадо оленей (−600,−80): камера в 45 м — пасутся (игрок вне 26 м)
  await camShot(page, 'deer_graze_1', -600, 12, -35, -600, 10, -80, 1600)
  await camShot(page, 'deer_graze_2', -600, 12, -35, -600, 10, -80, 1600)
  // второе стадо (220,−120) крупнее в кадре
  await camShot(page, 'deer_graze_3', 220, 16, -75, 220, 13, -120, 1600)
  // кабан (140,80) — рыхлит носом
  await camShot(page, 'boar_root', 140, 10, 95, 140, 9, 80, 1600)
  // ЗАЯЦ: (−135,−60) кормится — камера 25 м
  await camShot(page, 'hare_feed', -135, 7, -35, -135, 6, -60, 1600)
  // заяц в бегстве: камера вплотную (5 м) — убегает прыжками
  await camShot(page, 'hare_flee', -133, 5, -55, -140, 5, -70, 700)
  await camShot(page, 'hare_flee_2', -133, 5, -55, -145, 5, -75, 700)
  // олени в бегстве (галоп): камера в центре стада
  await camShot(page, 'deer_flee', -600, 10, -80, -600, 10, -110, 700)
  await camShot(page, 'deer_flee_2', -600, 10, -80, -600, 10, -110, 900)

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
