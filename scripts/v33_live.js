// ============================================================
// v33 «НОЧНАЯ СМЕНА»: живые проверки ночного цикла, луны,
// звёзд, фонарика, зрения ботов и ночных огней.
//  1. Мир собирается, десант, 0 ошибок
//  2. ДЕНЬ: звёзды/луна невидимы, солнце видно, фонарик
//     тумблится (свет 3.4/0), зрение ботов ×1
//  3. ЗАКАТ (~305 с): прожекторы 4/4, лучи нарастают,
//     порог розжига 275/290 с
//  4. НОЧЬ (~460 с): звёзды 0.92, луна видна, солнце СКРЫТО,
//     небо тёмное, боты видят ×0.45, лампы светятся,
//     маяк ярче, прожекторы на максимуме
//  5. ФОНАРИК В НОЧИ: ×1.55 демаскировка (playerVisMul),
//     свет следует за камерой, HUD-флаг
//  6. СКРИНШОТЫ: день, закат тюрьмы, ночь: небо (луна+
//     звёзды), храм с фонариком, тюрьма в прожекторах,
//     маяк, фонари Лугового
//  7. ФПС, 0 ошибок
// Запуск: bun scripts/v33_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'
const NIGHT_T = 460     // p=0.73 → nightK=1 (полная ночь)
const SUNSET_T = 305    // p=0.484 → закат, прожекторы полные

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
  const log = fs.openSync('/tmp/v33_dev.log', 'w')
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
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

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
      for (const d of document.querySelectorAll('div')) {
        if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
          if (d.parentElement) d.parentElement.classList.add('snap-hide')
        }
      }
    })

    // ---------- 2. ДЕНЬ ----------
    const day = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 100
      g.update()
      const w = g.world
      return {
        starsVis: w.stars.visible, starsOp: +w.starsMat.opacity.toFixed(3),
        moonVis: w.moonGroup.visible,
        sunVis: w.sunGroup.visible,
        beamOp: w.searchlights.length ? +w.searchlights[0].beamMat.opacity.toFixed(3) : -1,
        detectMul: +g.bots.detectMul.toFixed(3),
        lampR: +w.lampGlowMats[0].emissive.r.toFixed(3),
        lampPool: +w.lampPoolMat.opacity.toFixed(3),
        beaconOp: +w.beaconMats[0].opacity.toFixed(3),
        slVisible: w.searchlights.filter(s => s.group.visible).length,
      }
    })
    check('день: звёзды НЕ видны', !day.starsVis && day.starsOp === 0, `visible=${day.starsVis}, op=${day.starsOp}`)
    check('день: луна НЕ видна', !day.moonVis)
    check('день: солнце ВИДНО', day.sunVis)
    check('день: прожекторы ВЫКЛ (0/4)', day.slVisible === 0)
    check('день: боты видят ×1', day.detectMul === 1)
    check('день: лампы «выключены» (тусклый emissive, пятно 0)', day.lampR < 0.2 && day.lampPool === 0, `r=${day.lampR}, pool=${day.lampPool}`)
    check('день: маяк — обычная яркость 0.16', Math.abs(day.beaconOp - 0.16) < 0.01, `${day.beaconOp}`)

    // фонарик: тумблер днём (свет есть, но демаскировки НЕТ)
    const flashDay = await page.evaluate(() => {
      const g = window.__gameRef.current
      const r1 = g.toggleFlashlight()
      g.update()
      const on1 = { flash: g.flashlight, inten: +g.flashSpot.intensity.toFixed(2), vis: g.bots.playerVisMul }
      const r2 = g.toggleFlashlight()
      g.update()
      const on2 = { flash: g.flashlight, inten: +g.flashSpot.intensity.toFixed(2), vis: g.bots.playerVisMul }
      return { r1, r2, on1, on2, toggled: g.flashlightToggled, spot: !!g.flashSpot }
    })
    check('фонарик: ВКЛ днём — конус светит (1000 кд)', flashDay.on1.flash === true && Math.abs(flashDay.on1.inten - 1000) < 1, `i=${flashDay.on1.inten}`)
    check('фонарик: ВКЛ днём — НЕ демаскирует (×1)', flashDay.on1.vis === 1, `vis=${flashDay.on1.vis}`)
    check('фонарик: ВЫКЛ — свет погас', flashDay.on2.flash === false && flashDay.on2.inten === 0)
    check('фонарик: 2 переключения, свет создан лениво', flashDay.toggled === 2 && flashDay.spot === true)
    check('фонарик: тосты «ФОНАРИК: ВКЛ/ВЫКЛ»', flashDay.r1.includes('ВКЛ') && flashDay.r2.includes('ВЫКЛ'))

    // снимок дня: холм церкви (контроль освещения)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 100
      g.player.pos.set(-30, 13.8, -330); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, 30)   // смотреть на храм (−Z)
      g.player.pitch = 0.06
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_day.jpg', 'контроль: день, холм Никольской')

    // ---------- 3. ЗАКАТ: порог прожекторов ----------
    const thr = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 275; g.update()
      const off = g.world.searchlights.filter(s => s.group.visible).length
      g.matchTime = 290; g.update()
      const sl = g.world.searchlights
      return { off, on: sl.filter(s => s.group.visible).length, beamOp: +sl[0].beamMat.opacity.toFixed(3) }
    })
    check('прожекторы: 275 с — ещё ВЫКЛ (0/4)', thr.off === 0)
    check('прожекторы: 290 с — уже ВКЛ, розжиг ~281 с', thr.on === 4, `${thr.on}/4, beam=${thr.beamOp}`)

    // закатный снимок тюрьмы (полные лучи + оранжевое небо)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 305
      g.player.pos.set(-60, 9.6, 572); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, -48)   // взгляд СКВОЗЬ ворота во двор (к z+)
      g.player.pitch = 0.05
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_sunset.jpg', 'закат: тюрьма, лучи вышек, оранжевое небо')

    // ---------- 4. НОЧЬ ----------
    const night = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 460
      g.update()
      const w = g.world
      const skyL = w.skyUniforms.topColor.value.getHSL({ h: 0, s: 0, l: 0 }).l
      return {
        starsVis: w.stars.visible, starsOp: +w.starsMat.opacity.toFixed(3),
        starsAtCam: w.stars.position.distanceTo(g.camera.position) < 0.01,
        moonVis: w.moonGroup.visible,
        moonCoreOp: +(w.moonMats[0].opacity.toFixed(3)),
        moonAt: +w.moonGroup.position.y.toFixed(1),
        sunVis: w.sunGroup.visible,
        sunElev: +g._dayState.sunElev.toFixed(3),
        nightK: +g._dayState.nightK.toFixed(3),
        skyL: +skyL.toFixed(3),
        detectMul: +g.bots.detectMul.toFixed(3),
        lampR: +w.lampGlowMats[0].emissive.r.toFixed(3),
        lampPool: +w.lampPoolMat.opacity.toFixed(3),
        beaconOp: +w.beaconMats[0].opacity.toFixed(3),
        slVisible: w.searchlights.filter(s => s.group.visible).length,
        slBeam: +w.searchlights[0].beamMat.opacity.toFixed(3),
        ambI: +g.ambientLight.intensity.toFixed(3),
      }
    })
    check('ночь: nightK = 1 (полная)', night.nightK === 1)
    check('ночь: звёзды ВИДНЫ (op 0.92, купол у камеры)', night.starsVis && Math.abs(night.starsOp - 0.92) < 0.02 && night.starsAtCam,
      `op=${night.starsOp}`)
    check('ночь: ЛУНА видна (диск 0.96)', night.moonVis && night.moonCoreOp > 0.9, `core=${night.moonCoreOp}`)
    check('ночь: солнце СКРЫТО (за горизонтом)', !night.sunVis && night.sunElev < 0, `elev=${night.sunElev}`)
    check('ночь: небо ТЁМНОЕ (L < 0.03)', night.skyL < 0.03, `L=${night.skyL}`)
    check('ночь: боты видят ×0.45 (как в тумане)', Math.abs(night.detectMul - 0.45) < 0.02, `×${night.detectMul}`)
    check('ночь: лампы ГОРИТ (тёплый emissive)', night.lampR > 0.7, `r=${night.lampR}`)
    check('ночь: пятна света под фонарями (пул 0.24)', Math.abs(night.lampPool - 0.24) < 0.02, `${night.lampPool}`)
    check('ночь: маяк ЯРЧЕ (0.34)', Math.abs(night.beaconOp - 0.34) < 0.01, `${night.beaconOp}`)
    check('ночь: прожекторы 4/4 на максимуме (0.25)', night.slVisible === 4 && Math.abs(night.slBeam - 0.25) < 0.01,
      `${night.slVisible}/4, beam=${night.slBeam}`)
    check('ночь: ambient притушен (< 0.5)', night.ambI < 0.5, `${night.ambI}`)

    // ---------- 5. ФОНАРИК В НОЧИ ----------
    const flashNight = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.toggleFlashlight()
      g.update()
      const cam = g.camera
      const spot = g.flashSpot
      // направление взгляда — через методы самих Vector3 (без THREE-глобала)
      const dir = cam.getWorldDirection(spot.position.clone())
      const spotOk = spot.position.distanceTo(cam.position.clone().addScaledVector(dir, 0.35)) < 0.01
      const tgtOk = spot.target.position.distanceTo(cam.position.clone().addScaledVector(dir, 40)) < 0.01
      return {
        flash: g.flashlight, inten: +spot.intensity.toFixed(2),
        vis: g.bots.playerVisMul,
        hud: g.hudState().flashOn,
        nightKHud: +g.hudState().nightK.toFixed(2),
        spotOk, tgtOk,
      }
    })
    check('фонарик: в ночи светит (1000 кд)', flashNight.flash === true && Math.abs(flashNight.inten - 1000) < 1)
    check('фонарик: ДЕМАСКИРУЕТ — боты видят игрока с ×1.55', flashNight.vis === 1.55, `×${flashNight.vis}`)
    check('фонарик: HUD-флаг flashOn + nightK', flashNight.hud === true && flashNight.nightKHud === 1)
    check('фонарик: конус СЛЕДУЕТ за камерой (поз + цель)', flashNight.spotOk && flashNight.tgtOk)

    // снимок: БЕЛЫЙ храм + фонарик ночью (стена наоса ловит конус)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-30, 13.8, -330); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, 30)
      g.player.pitch = 0.12
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_night_church.jpg', 'ночь: фонарик освещает белые стены храма')

    // снимок: небо — луна, звёзды, млечный путь (с плато маяка, WSW)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-742, 8.9, -100); g.player.vel.set(0, 0, 0)
      g.player.yaw = 0.5576   // WSW — на луну (азимут 3.70, высота 34°)
      g.player.pitch = 0.38
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_night_sky.jpg', 'ночь: луна + звёзды + млечный путь над морем')

    // снимок: тюрьма в прожекторах (полная ночь)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-60, 9.6, 572); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, -48)
      g.player.pitch = 0.05
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_night_prison.jpg', 'ночь: тюрьма, 4 прожектора по двору')

    // снимок: маяк — лучи в темноте (ярче ночью)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-720, 7.9, -135); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(48, 0)   // на башню маяка (к x−)
      g.player.pitch = 0.2
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_night_lighthouse.jpg', 'ночь: маяк «РУМБ», вращающиеся лучи')

    // снимок: Луговое — тёплые фонари на тёмной улице
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-180, 17.5, -130); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(-0, 30)
      g.player.pitch = 0.06
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_night_town.jpg', 'ночь: Луговое, уличные фонари')

    // выключаем фонарик (чистота состояния)
    await page.evaluate(() => { window.__gameRef.current.toggleFlashlight(); window.__gameRef.current.update() })

    // ---------- 7. ФПС и ошибки ----------
    const fps = await page.evaluate(() => Math.round(window.__gameRef.current.fpsAvg))
    check('ФПС (headless-софтрендер, порог 3)', fps >= 3, `${fps} fps`)
    check('0 ошибок JS/console за матч', errors.length === 0, errors.slice(0, 3).join(' | ') || 'чисто')

    await browser.close()
  } catch (e) {
    check('живой тест упал', false, String(e).slice(0, 200))
  } finally {
    await stopDev(dev)
  }

  const ok = results.filter(r => r.ok).length
  console.log(`\nИТОГ v33 LIVE: ${ok}/${results.length}`)
  if (ok < results.length) process.exit(1)
}

main()
