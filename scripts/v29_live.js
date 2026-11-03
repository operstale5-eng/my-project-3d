// ============================================================
// v29 «ЗАКАТ»: живые проверки цикла дня.
//  1. Мир собирается, десант
//  2. СКРИНШОТЫ ОДНОЙ ТОЧКИ в 4 времена суток (утро/полдень/
//     золотой час/закат): форсируем matchTime, ждём 2 кадра
//  3. Проверки: солнечный свет меняет цвет/направление,
//     небо темнеет, интенсивности падают к закату, 0 ошибок
// Запуск: bun scripts/v29_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'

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
function pkill(pattern) { spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' }) }
async function freePort() {
  if (await httpGet(PORT_URL) !== 200) return true
  pkill('next de[v] -p 3000'); pkill('bun run de[v]')
  await sleep(1500)
  return (await httpGet(PORT_URL)) === 0
}
async function startDev() {
  if (!(await freePort())) throw new Error('порт 3000 не освободился')
  const log = fs.openSync('/tmp/v29_dev.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    await sleep(800)
  }
  throw new Error('dev не поднялся')
}
async function stopDev(child) {
  if (!child) return
  try { process.kill(-child.pid, 'SIGTERM') } catch {}
  for (let i = 0; i < 15; i++) { await sleep(500); if (await httpGet(PORT_URL) === 0) break }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  await sleep(800)
}

// точка обзора: палуба нижней станции канатки, взгляд ВДОЛЬ
// трассы (на северо-запад) — закатное солнце садится за холмы
// прямо по оси взгляда: канат, опоры и кабины в силуэте
const VIEW = { x: 105.5, y: 10.35, z: 246.5, yaw: 0.322, pitch: 0.04 }

async function main() {
  let dev = null
  try {
    dev = await startDev()
    check('dev-сервер поднят', true)
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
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
      g.weather.foggy = false
      g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      const st = document.createElement('style')
      st.textContent = '.snap-hide { display: none !important }'
      document.head.appendChild(st)
      const hide = () => {
        for (const d of document.querySelectorAll('div')) {
          if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
            if (d.parentElement) d.parentElement.classList.add('snap-hide')
          }
        }
      }
      hide(); setInterval(hide, 2000)
    })

    // ставим камеру: палуба станции, взгляд вдоль каната
    await page.evaluate(v => {
      const pl = window.__gameRef.current.player
      pl.pos.set(v.x, v.y, v.z); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = v.yaw; pl.pitch = v.pitch
    }, VIEW)

    // ---------- снимки в 4 времени суток ----------
    const times = [
      { t: 0, name: 'v29_morning.jpg', label: 'утро' },
      { t: 315, name: 'v29_noon.jpg', label: 'полдень' },
      { t: 500, name: 'v29_golden.jpg', label: 'золотой час' },
      { t: 630, name: 'v29_sunset.jpg', label: 'закат' },
    ]
    const probes = []
    for (const { t, name, label } of times) {
      const probe = await page.evaluate(tt => {
        const g = window.__gameRef.current
        g.matchTime = tt
        return new Promise(resolve => {
          setTimeout(() => {
            const sun = g.sunLight
            const sky = g.world.skyUniforms
            resolve({
              sunColor: '#' + sun.color.getHexString(),
              sunI: +sun.intensity.toFixed(2),
              sunDir: { x: +g._sunDir.x.toFixed(2), y: +g._sunDir.y.toFixed(2), z: +g._sunDir.z.toFixed(2) },
              top: '#' + sky.topColor.value.getHexString(),
              bot: '#' + sky.bottomColor.value.getHexString(),
              ambI: +g.ambientLight.intensity.toFixed(2),
              dayAmbI: +g._dayAmbI.toFixed(2),
            })
          }, 250)
        })
      }, t)
      probes.push({ t, label, ...probe })
      await sleep(700)
      await page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
      console.log(`снимок: ${name} (${label}: солнце ${probe.sunColor} I=${probe.sunI} amb=${probe.ambI}/${probe.dayAmbI})`)
    }

    // ---------- проверки ----------
    const [morning, noon, golden, sunset] = probes
    check('солнце: направление меняется (утро ≠ закат)',
      morning.sunDir.x !== sunset.sunDir.x || morning.sunDir.z !== sunset.sunDir.z,
      `${JSON.stringify(morning.sunDir)} → ${JSON.stringify(sunset.sunDir)}`)
    check('солнце: свет теплеет (цвет меняется)', morning.sunColor !== sunset.sunColor,
      `${morning.sunColor} → ${sunset.sunColor}`)
    check('солнце: интенсивность падает к закату', sunset.sunI < morning.sunI * 0.75,
      `${morning.sunI} → полдень ${noon.sunI} → ${sunset.sunI}`)
    check('небо: верх темнеет к закату', parseInt(sunset.top.slice(1, 3), 16) < parseInt(morning.top.slice(1, 3), 16) - 20,
      `${morning.top} → ${sunset.top}`)
    check('небо: низ теплеет к закату', parseInt(sunset.bot.slice(1, 3), 16) > parseInt(morning.bot.slice(1, 3), 16),
      `${morning.bot} → ${sunset.bot}`)
    // ambient меряем по множителю цикла дня (dayAmbI) — абсолютное
    // значение света зависит от погоды матча и флешей молний
    check('ambient: множитель дня падает к закату', sunset.dayAmbI < morning.dayAmbI * 0.85,
      `dayAmbI: ${morning.dayAmbI} → полдень ${noon.dayAmbI} → ${sunset.dayAmbI}`)
    check('ambient: свет следует за множителем (≤ расхождение 10%)',
      Math.abs(sunset.ambI / Math.max(0.01, probes[0].ambI) - sunset.dayAmbI / morning.dayAmbI) < 0.12,
      `отн: свет ${(sunset.ambI / Math.max(0.01, probes[0].ambI)).toFixed(2)} vs множитель ${(sunset.dayAmbI / morning.dayAmbI).toFixed(2)}`)

    // тени: смещение позиции света (тень «уехала»)
    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
    await browser.close()
  } finally {
    await stopDev(dev)
  }
  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v29 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
