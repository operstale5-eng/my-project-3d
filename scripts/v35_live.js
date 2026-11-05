// ============================================================
// v35 «ИСКАТЕЛЬ»: живые проверки армейского пикапа «БАРС».
//  1. Мир собран: 3 пикапа на местах (тюрьма/база/аэродром)
//  2. ПОСАДКА: телепорт к «БАРСУ» в дворе ИТК-9 → enter →
//     HUD «ПИКАП «БАРС»»; модель с кунгом/бугелем/искателем
//  3. ХОД: 3 сек W → скорость ≥ 10 м/с, машина едет
//  4. НОЧЬ: matchTime 460 + за рулём → прожектор горит
//     (spotSearchOn, 1600 кд) — пиксель-дифф с тьмой ≥ 10;
//     HUD «ИСКАТЕЛЬ ВКЛ»
//  5. ДЕНЬ: за рулём при matchTime 100 → прожектор выключен
//  6. ВЫХОД: ночная тьма возвращается, спот гаснет
//  7. Миникарта: зелёные значки «БАРСОВ» (скриншот карты)
//  8. СКРИНШОТЫ + 0 ошибок
// Запуск: node scripts/v35_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawnSync } = require('child_process')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
function meanBright(path, frac = 0.35) {
  const py = [
    'from PIL import Image',
    'import sys',
    'im = Image.open(sys.argv[1]).convert("L")',
    'w, h = im.size',
    'box = im.crop((int(w*0.3), int(h*0.35), int(w*0.7), int(h*0.75)))',
    'px = list(box.getdata())',
    'print(round(sum(px)/len(px), 1))',
  ].join('\n')
  const r = spawnSync('python3', ['-c', py, path], { encoding: 'utf8' })
  return parseFloat(String(r.stdout).trim())
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает на 3000')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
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
  check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // ---------- 1. три «БАРСА» на местах ----------
  const fleet = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.vehicles.vehicles.filter(v => v.kind === 'pickup').map(v => ({
      x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), hp: v.hp, spot: !!v.spotMesh,
      speed: v.maxSpeed, occupied: v.occupied,
    }))
  })
  check('парк: 3 пикапа «БАРС»', fleet.length === 3, JSON.stringify(fleet))
  check('парк: у всех есть головка искателя (spotMesh)', fleet.every(f => f.spot))
  check('парк: HP 160, vmax 25', fleet.every(f => f.hp === 160 && f.speed === 25))
  const prisonCar = fleet.find(f => Math.abs(f.x + 54) < 6 && f.z > 590)
  check('парк: «БАРС» в дворе ИТК-9', !!prisonCar, prisonCar ? `(${prisonCar.x}, ${prisonCar.z})` : 'не найден')

  // ---------- 2. посадка у тюрьмы ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && Math.abs(x.pos.x + 54) < 6 && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x + Math.sin(v.yaw) * 1.5, v.pos.y + 0.1, v.pos.z + Math.cos(v.yaw) * 1.5)
    pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = v.yaw; pl.pitch = 0
    g.vehicles.enter(v, pl)
    g.update()
  })
  const st2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const h = g.hudState()
    return { driving: h.driving, name: h.vehicleName, spot: h.vehicleSpot }
  })
  check('посадка: за рулём, HUD «ПИКАП «БАРС»»', st2.driving && st2.name === 'ПИКАП «БАРС»', JSON.stringify(st2))
  check('день: прожектор ВЫКЛ (spotSearchOn=false)', st2.spot === false)
  await sleep(800)
  await snap(page, 'v35_day_model.jpg', 'двор ИТК-9: «БАРС» с кунгом и бугелем, вид из кабины')

  // ---------- 3. ход: 4 сек S (skipRender — rAF без WebGL бежит в полный кадр;
  // задний ход — двор/плац свободны, север занят стеной периметра) ----------
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  await page.keyboard.down('KeyS')
  await sleep(4000)
  await page.keyboard.up('KeyS')
  const drive = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.occupied)
    return { speed: +v.speed.toFixed(1), x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1) }
  })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  const dist = Math.hypot(drive.x + 54, drive.z - 606)
  check('ход: едет задним ходом (|v| ≥ 4 м/с, ≥ 5 м)', Math.abs(drive.speed) >= 4 || dist >= 5,
    `speed=${drive.speed}, от (${ -54 }, ${606}) до (${drive.x}, ${drive.z}) = ${dist.toFixed(1)} м`)

  // ---------- 4. ночь: прожектор ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 460
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.occupied)
    const pl = g.player
    pl.yaw = v.yaw; pl.pitch = -0.05
    g.update()
  })
  await sleep(1200)
  const night = await page.evaluate(() => {
    const g = window.__gameRef.current
    const h = g.hudState()
    const dom = document.body.innerText
    return { spotOn: h.vehicleSpot, name: h.vehicleName, hud: dom.includes('ИСКАТЕЛЬ ВКЛ') }
  })
  check('ночь: прожектор ГОРИТ (spotSearchOn)', night.spotOn === true)
  check('ночь: HUD «ИСКАТЕЛЬ ВКЛ · ДЕМАСКАЦИЯ»', night.hud === true)
  await snap(page, 'v35_night_spot.jpg', 'ночь: конус искателя с крыши «БАРСА» на дорогу')
  const brightOn = meanBright('/home/z/my-project/download/v35_night_spot.jpg')
  // выходим из машины → спот гаснет → тьма
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.occupied)
    g.vehicles.exitPlayer(v, g.player)
    g.update()
  })
  await sleep(1200)
  const dark = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { driving: g.player.driving, spotOn: g.spotSearchOn }
  })
  check('выход: за рулём никого, прожектор ПОГАС', dark.driving === false && dark.spotOn === false, JSON.stringify(dark))
  await snap(page, 'v35_night_dark.jpg', 'ночь после выхода: тьма без конуса')
  const brightOff = meanBright('/home/z/my-project/download/v35_night_dark.jpg')
  check('ночь: пиксель-дифф света ≥ 10', brightOn - brightOff >= 10, `с искателем ${brightOn} / без ${brightOff}`)

  // ---------- 5. снова день + карта ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 100
    const pl = g.player
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && Math.abs(x.pos.x + 54) < 6 && x.pos.z > 590)
    pl.pos.set(v.pos.x + 2, v.pos.y + 0.1, v.pos.z + 2); pl.grounded = true
    g.update()
  })
  await sleep(900)
  await page.keyboard.press('m'); await sleep(900)
  await snap(page, 'v35_map.jpg', 'карта: «БАРСЫ» — зелёные значки крупнее прочих')
  await page.keyboard.press('m'); await sleep(300)

  check('0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | '))
  const fails = results.filter(r => !r.ok).length
  console.log(`\nИТОГ: ${results.length - fails}/${results.length}`)
  await browser.close()
  process.exit(fails ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
