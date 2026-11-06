// v41 облёт, часть 2: прицельные крупные планы дефектов
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v41'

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
  const look = (cx, cy, cz, tx, ty, tz) => {
    const dx = tx - cx, dz = tz - cz
    const yaw = Math.atan2(-dx, -dz)
    const pitch = -Math.atan2(ty - cy, Math.hypot(dx, dz))
    return cam(cx, cy, cz, yaw, pitch)
  }
  const snap = async n => { await sleep(1700); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // пересечение Р-1 × дом (-50,55): стоим на оси в 25 м, смотрим на дом
  await look(-31.5, 24, 38, -52, 21, 57); await snap('06b_R1_through_house')
  // пересечение Р-4 × дом (30,45)
  await look(9.5, 24, 23, 30, 21, 45); await snap('07b_R4_through_house')
  // пересечение Р-9 × склад порта (516,15)
  await look(523, 14, 42, 516, 12, 15); await snap('09b_R9_warehouse')
  // пересечение Р-19 × руины (-200,-562)
  await look(-168, 13.5, -562, -202, 11, -562); await snap('10b_R19_ruin')
  // ЛУГОВОЕ Р-12 (-217,-112)
  await look(-201, 17.5, -133, -218, 15, -111); await snap('08b_R12_house')
  // лодка крупно (у самой воды)
  await look(243, 2.0, 210, 251, 0.8, 201); await snap('01b_boat_close')
  // пирс: настил/сваи крупно с воды сбоку
  await look(230, 2.5, 178, 240, 2.0, 193); await snap('02b_pier_side')
  // берег у опор железного моста (северо-запад санатория)
  await look(168, 10, 220, 180, 3, 200); await snap('03b_bridge_shore')
  // променад-полка + пляж санатория
  await look(196, 6.5, 212, 205, 3.2, 193); await snap('03c_promenade')
  // хутор (-110,-549) крупно
  await look(-96, 9.5, -535, -110, 7.5, -549); await snap('14b_hutor')
  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
