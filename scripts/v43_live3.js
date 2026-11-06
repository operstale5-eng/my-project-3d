// ============================================================
// v43_live3.js — СУПЕР-КРУПНЫЕ планы животных (3–4 м) для
// документации анимации: пастьба оленя (голова вниз, кивки),
// галоп (ноги в позе бега), заяц (уши, прыжок).
// Запуск: node scripts/v43_live3.js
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
    // спокойный режим фауны + следящая камера
    if (!g.__faunaPatched) {
      g.__faunaPatched = true
      const upd = g.fauna.update.bind(g.fauna)
      g.fauna.update = (dt, pp, alive, vuln) => upd(dt, pp, g.__calm ? false : alive, g.__calm ? false : vuln)
    }
    g.__calm = true
    window.__follow = null
    window.__camTimer = setInterval(() => {
      const gg = window.__gameRef.current
      const f = window.__follow
      if (!gg || !f) return
      const a = gg.fauna.animals[f.idx]
      if (!a) return
      const pl = gg.player
      const fx = a.pos.x + f.dx, fz = a.pos.z + f.dz
      pl.pos.set(fx, a.pos.y + f.dy, fz); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      const dx = a.pos.x - pl.pos.x, dz = a.pos.z - pl.pos.z
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = Math.atan2(a.pos.y + f.aimY - pl.pos.y, Math.hypot(dx, dz))
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0)
    }, 33)
  })
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(600)

  // олень пастьба: камера 3.5 м сбоку-спереди
  const deerIdx = await page.evaluate(() => window.__gameRef.current.fauna.animals.findIndex(a => a.kind === 'deer' && a.alive))
  await page.evaluate(i => { window.__follow = { idx: i, dx: 3.0, dy: 1.6, dz: 1.6, aimY: 1.0 } }, deerIdx)
  await sleep(3000)
  for (let k = 1; k <= 3; k++) {
    await page.screenshot({ path: `${OUT}/close_deer_graze_${k}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок close_deer_graze_' + k)
    await sleep(700)
  }

  // кабан рыхлит: 3 м
  const boarIdx = await page.evaluate(() => window.__gameRef.current.fauna.animals.findIndex(a => a.kind === 'boar' && a.alive))
  await page.evaluate(i => { window.__follow = { idx: i, dx: 2.6, dy: 1.2, dz: 1.4, aimY: 0.55 } }, boarIdx)
  await sleep(2600)
  for (let k = 1; k <= 2; k++) {
    await page.screenshot({ path: `${OUT}/close_boar_${k}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок close_boar_' + k)
    await sleep(700)
  }

  // заяц сидит: 2.2 м
  const hareIdx = await page.evaluate(() => window.__gameRef.current.fauna.animals.findIndex(a => a.kind === 'hare' && a.alive))
  await page.evaluate(i => { window.__follow = { idx: i, dx: 1.9, dy: 0.8, dz: 1.0, aimY: 0.3 } }, hareIdx)
  await sleep(2400)
  for (let k = 1; k <= 2; k++) {
    await page.screenshot({ path: `${OUT}/close_hare_${k}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок close_hare_' + k)
    await sleep(600)
  }

  // БЕГСТВО: включаем страх — камера следует за бегущим оленем в 3 м
  await page.evaluate(() => { window.__gameRef.current.__calm = false })
  await page.evaluate(i => { window.__follow = { idx: i, dx: 2.6, dy: 1.5, dz: 1.6, aimY: 1.0 } }, deerIdx)
  await sleep(500)
  for (let k = 1; k <= 3; k++) {
    await page.screenshot({ path: `${OUT}/close_deer_gallop_${k}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок close_deer_gallop_' + k)
    await sleep(240)
  }
  // заяц в прыжке
  await page.evaluate(i => { window.__follow = { idx: i, dx: 2.0, dy: 0.9, dz: 1.0, aimY: 0.35 } }, hareIdx)
  await sleep(350)
  for (let k = 1; k <= 3; k++) {
    await page.screenshot({ path: `${OUT}/close_hare_hop_${k}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок close_hare_hop_' + k)
    await sleep(200)
  }

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
