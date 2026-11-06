// ============================================================
// v42 «ПЕРЕСМОТР» (v2): сплошной облёт ВСЕЙ карты по сетке 6×6
// ФИКС против v1: знак питча (положительный = ВВЕРХ), вочдог
// 30 Гц удерживает позицию/углы (гасит decay/clamp), viewmodel
// скрыт (не мешает VLM). Снимки в /tmp/v42 для дефектовки.
// Запуск: node scripts/v42_grid.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v42'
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

  // вочдог: удерживает камеру игрока в заданной точке/углах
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
      pl.viewModel.visible = false
      g.player.driving = null
    }, 33)
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      // ПИТЧ: положительный = вверх → цель НИЖЕ даёт отрицательный
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const terrainH = (x, z) => page.evaluate(([x, z]) => window.__terr(x, z), [x, z])

  const snap = async n => {
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 85 })
    console.log('снимок: ' + n)
  }

  // ---- ПРОХОД 1: сетка 6×6, шаг 280, высота 200, питч вниз ~65° ----
  const G = [-700, -420, -140, 140, 420, 700]
  let k = 0
  for (const z of G) {
    for (const x of G) {
      const h = (await terrainH(x, z)) + 200
      const tz = z - 90, tx = x
      const th = await terrainH(tx, tz)
      await look(x, h, z, tx, th, tz)
      k++
      await snap(`g${String(k).padStart(2, '0')}_x${x}_z${z}`)
    }
  }

  // ---- ПРОХОД 2: 21 локация с 80 м, взгляд в центр ----
  const towns = await page.evaluate(() =>
    window.__gameRef.current.world.towns.map(t => ({ name: t.name, x: t.x, z: t.z })))
  for (const t of towns) {
    const ox = t.x + 55, oz = t.z + 55
    const h = (await terrainH(ox, oz)) + 80
    const th = await terrainH(t.x, t.z)
    await look(ox, h, oz, t.x, th + 4, t.z)
    const nm = t.name.replace(/[^A-ZА-Я0-9]+/gi, '_').slice(0, 22)
    await snap(`t_${nm}`)
  }

  // ---- карта ----
  await page.keyboard.press('m')
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/map.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: map')

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
