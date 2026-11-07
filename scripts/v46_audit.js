// ============================================================
// v46_audit.js — АУДИТ КАРТЫ v46 (по репорту «посмотри есть ли
// что то некорректное и есть ли баги»):
//  фаза A: воздушная сетка 5×5 (шаг 320, h 230, нос вниз)
//  фаза B: прицельные снимки локаций (города, парк, жд, мосты)
// Снимки → /tmp/v46/, затем VLM-дефектовка по каждому.
// Запуск: node scripts/v46_audit.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v46'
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
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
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
    }, 33)
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch, hold: true }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const snap = async n => {
    await sleep(850)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 })
    console.log('снимок: ' + n)
  }

  // ---- ФАЗА A: воздушная сетка 5×5 ----
  // ряды с севера (z=-640) на юг (z=+640), шаг 320
  let k = 0
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const x = -640 + c * 320
      const z = -640 + r * 320
      await look(x, 230, z, x, 0, z + 60) // нос вниз, чуть на юг
      await snap(`A_${String(++k).padStart(2, '0')}_x${x}_z${z}`)
    }
  }

  // ---- ФАЗА B: прицельные снимки ----
  const spots = [
    // [name, cx, cy, cz, tx, ty, tz]
    ['B_park_wheel',    120, 60, 490,  120, 12, 490],      // парк: колесо сверху
    ['B_railway',       -60, 45, 430,   20, 8, 350],       // разъезд + узкоколейка
    ['B_central',       0, 90, 0,       0, 22, 0],         // Центральный
    ['B_zhelezn',       350, 90, 380,   350, 12, 380],     // Железногорск
    ['B_port',          540, 70, 100,   540, 6, 100],      // Порт Затон
    ['B_base',          60, 80, -140,   60, 26, -140],     // военная база
    ['B_farm',          40, 55, 180,    40, 18, 180],      // ферма
    ['B_sanator',       145, 55, 178,   145, 6, 178],      // санаторий + пирс
    ['B_prison',        -60, 60, 620,   -60, 9, 620],      // тюрьма
    ['B_bridge2',       430, 40, -430,  430, 8, -430],     // Дубки
    ['B_kamenka',       -520, 55, 480,  -520, 8, 480],     // Каменка
    ['B_primorsk',      -430, 60, -380, -430, 10, -380],   // Приморск
  ]
  for (const [n, cx, cy, cz, tx, ty, tz] of spots) {
    await look(cx, cy, cz, tx, ty, tz)
    await snap(n)
  }

  console.log('page errors: ' + errors.length)
  for (const e of errors) console.log('ERR: ' + e)
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
