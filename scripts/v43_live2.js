// ============================================================
// v43_live2.js — прицельные СЪЁМКИ ЖИВОТНЫХ с динамическим
// сопровождением камеры. Для «мирных» кадров фауна обновляется
// с playerAlive=false (олень не бежит от камеры в 10 м — видно
// пастьбу/анимацию); для «бегства» — настоящий вызов.
// Запуск: node scripts/v43_live2.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v43'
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

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(600)

  // режим слежения: __follow = { idx, dx, dz, dist, follow: bool }
  await page.evaluate(() => {
    window.__follow = null
    window.__camTimer = setInterval(() => {
      const g = window.__gameRef.current
      const f = window.__follow
      if (!g || !f) return
      const a = g.fauna.animals[f.idx]
      if (!a) return
      const pl = g.player
      if (f.hold) {
        pl.pos.set(f.x, f.y, f.z); pl.vel.set(0, 0, 0)
      } else {
        pl.pos.set(a.pos.x + f.dx, a.pos.y + f.dy, a.pos.z + f.dz); pl.vel.set(0, 0, 0)
      }
      pl.state = 'ground'; pl.grounded = true
      const tx = f.hold ? f.tx : a.pos.x, ty = f.hold ? f.ty : a.pos.y + f.aimY, tz = f.hold ? f.tz : a.pos.z
      const dx = tx - pl.pos.x, dz = tz - pl.pos.z
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = Math.atan2(ty - pl.pos.y, Math.hypot(dx, dz))
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0)
    }, 33)
  })

  // --- «мирный» режим: фауна не боится камеры ---
  await page.evaluate(() => {
    const g = window.__gameRef.current
    if (!g.__faunaPatched) {
      g.__faunaPatched = true
      const upd = g.fauna.update.bind(g.fauna)
      g.__faunaReal = upd
      g.fauna.update = (dt, pp, alive, vuln) => upd(dt, pp, g.__calm ? false : alive, g.__calm ? false : vuln)
    }
    g.__calm = true
  })

  // олень: пастьба крупно (камера в 9 м)
  const deerIdx = await page.evaluate(() => {
    const g = window.__gameRef.current
    const i = g.fauna.animals.findIndex(a => a.kind === 'deer' && a.alive)
    return i
  })
  console.log('олень idx=' + deerIdx)
  await page.evaluate(i => { window.__follow = { idx: i, dx: 9, dy: 2.2, dz: 5, aimY: 1.0 } }, deerIdx)
  await sleep(2500)
  await page.screenshot({ path: `${OUT}/anim_deer_graze_1.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_deer_graze_1')
  await sleep(1300)
  await page.screenshot({ path: `${OUT}/anim_deer_graze_2.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_deer_graze_2')

  // кабан: рыхлит носом (камера в 7 м)
  const boarIdx = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.fauna.animals.findIndex(a => a.kind === 'boar' && a.alive)
  })
  await page.evaluate(i => { window.__follow = { idx: i, dx: 6, dy: 1.8, dz: 4, aimY: 0.6 } }, boarIdx)
  await sleep(2200)
  await page.screenshot({ path: `${OUT}/anim_boar_root_1.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_boar_root_1')
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/anim_boar_root_2.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_boar_root_2')

  // заяц: сидит/кормится (камера в 5 м)
  const hareIdx = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.fauna.animals.findIndex(a => a.kind === 'hare' && a.alive)
  })
  await page.evaluate(i => { window.__follow = { idx: i, dx: 4, dy: 1.2, dz: 3, aimY: 0.35 } }, hareIdx)
  await sleep(2000)
  await page.screenshot({ path: `${OUT}/anim_hare_sit_1.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_hare_sit_1')
  await sleep(900)
  await page.screenshot({ path: `${OUT}/anim_hare_sit_2.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_hare_sit_2')

  // --- «боевой» режим: настоящее поведение (бегство) ---
  await page.evaluate(() => { window.__gameRef.current.__calm = false })
  // заяц в бегстве: камера следует ЗА ним в 4 м — прыжки
  await page.evaluate(i => { window.__follow = { idx: i, dx: 4, dy: 1.4, dz: 2.5, aimY: 0.4 } }, hareIdx)
  await sleep(400)
  await page.screenshot({ path: `${OUT}/anim_hare_flee_1.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_hare_flee_1')
  await sleep(280)
  await page.screenshot({ path: `${OUT}/anim_hare_flee_2.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_hare_flee_2')
  await sleep(280)
  await page.screenshot({ path: `${OUT}/anim_hare_flee_3.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_hare_flee_3')

  // олень в галопе: камера следует сбоку в 7 м
  await page.evaluate(i => { window.__follow = { idx: i, dx: 7, dy: 2.0, dz: 3, aimY: 1.0 } }, deerIdx)
  await sleep(600)
  await page.screenshot({ path: `${OUT}/anim_deer_gallop_1.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_deer_gallop_1')
  await sleep(320)
  await page.screenshot({ path: `${OUT}/anim_deer_gallop_2.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_deer_gallop_2')
  await sleep(320)
  await page.screenshot({ path: `${OUT}/anim_deer_gallop_3.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок anim_deer_gallop_3')

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
