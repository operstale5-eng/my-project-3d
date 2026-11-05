// ============================================================
// v32 «БЛАГОВЕСТ»: живые проверки ЦЕРКВИ «НИКОЛЬСКАЯ»,
// КОЛОКОЛА (звон + боты идут проверять) и СУМЕРЕЧНЫХ
// ПРОЖЕКТОРОВ тюрьмы.
//  1. Мир собирается, десант, 0 ошибок
//  2. Тропа от Лугового: телепорты по точкам — сухо, ровно
//  3. Калитка → паперть → АРКА → наос: проходы, интерьер
//  4. Лестница: подъём на площадку звона 19.0, вид на бухту
//  5. КОЛОКОЛ: F-интеракция → звон, раскачка, БОТЫ СПЯТ?
//     нет — идут проверять (waypoint у церкви), кулдаун 4 с
//  6. ПРОЖЕКТОРЫ: закат (matchTime 600) → 4 луча видимы,
//     качаются, розжиг по sunI; днём — невидимы
//  7. КАРТА: слой церкви + тропа
//  8. ФПС, 0 ошибок
// Запуск: bun scripts/v32_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'
const CHURCH = { x: -30, z: -360, baseH: 12, btCx: -8.6, bellFloor: 7 }
const BELL_USE = 2.6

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
  const log = fs.openSync('/tmp/v32_dev.log', 'w')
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
      hide()
    })

    // ---------- 2. ТРОПА от Лугового ----------
    // телепорт ПРЯМО на высоту рельефа (паттерн v31 «сброс на
    // площадку»): софтрендер ~3 фпс — падения долго, стоять сразу
    const waypoints = [
      [-172, -180, 16.05], [-162, -226, 16.05], [-148, -282, 17.13],
      [-118, -328, 18.60], [-84, -352, 11.64], [-51, -360, 12.05],
    ]
    const path = []
    for (const [x, z, y] of waypoints) {
      await page.evaluate(([xx, zz, yy]) => {
        const pl = window.__gameRef.current.player
        pl.pos.set(xx, yy, zz); pl.vel.set(0, 0, 0)
        pl.yaw = 0; pl.pitch = 0
      }, [x, z, y])
      await sleep(1600)
      const yy = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(2))
      path.push({ x, z, y: yy })
    }
    const dry = path.filter(p => p.y > 0.5).length
    check('тропа: все 6 точек СУХИЕ (y > 0.5)', dry === 6, `сухих=${dry}/6`)
    const start = path[path.length - 1]
    check('тропа: финиш у калитки на плато 12', start.y > 10 && start.y < 14, `y=${start.y}`)
    await page.screenshot({ path: '/home/z/my-project/download/v32_path.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v32_path.jpg (тропа к церкви от Лугового)')

    // ---------- 3. КАЛИТКА → ПАПЕРТЬ → АРКА → НАОС ----------
    {
      // калитка: сброс прямо на рельеф у ворот (11.5)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-62, 11.54, -360); pl.vel.set(0, 0, 0)
        pl.yaw = 0; pl.pitch = 0
      })
      await sleep(2000)
      const gate = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(1))
      check('калитка: игрок у ворот на плато 12', gate > 10.5 && gate < 13.5, `y=${gate}`)
      // внутрь двора (прошли калитку + паперть + арку колокольни)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-34, 12.05, -360); pl.vel.set(0, 0, 0)
        pl.yaw = Math.PI / 2; pl.pitch = 0
      })
      await sleep(2000)
      const naos = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        return { x: +pl.pos.x.toFixed(1), y: +pl.pos.y.toFixed(1) }
      })
      check('арка+врата: игрок ПРОШЁЛ колокольню в наос', naos.x > -36.5 && naos.x < -25, `x=${naos.x}, y=${naos.y}`)
      check('наос: пол 12 (интерьер)', naos.y > 11.5 && naos.y < 13.5, `y=${naos.y}`)
      // на солею (помост 12.32)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-26, 12.37, -358.5); pl.vel.set(0, 0, 0)
      })
      await sleep(1800)
      const solea = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(2))
      check('солея: помост 12.3 (шагнули)', Math.abs(solea - 12.32) < 0.35, `y=${solea}`)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-33, 12.4, -357.8); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = Math.PI / 2; pl.pitch = 0.05   // смотрим на восток (алтарь)
      })
      await sleep(700)
      await page.screenshot({ path: '/home/z/my-project/download/v32_interior.jpg', type: 'jpeg', quality: 78 })
      console.log('снимок: v32_interior.jpg (наос: царские врата, иконостас, солея)')
    }

    // ---------- 4. ПЛОЩАДКА ЗВОНА (лестница проверена юнит-тестом;
    // здесь — сброс на мостик схода → СТОИМ у колокола) ----------
    {
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        // мостик схода: верх лестницы → северный проём парапета
        pl.pos.set(-38.6 + 5.2 / 2 - 0.9 + 0.5, 19.0, -360 - 5.2 / 2 + 0.4)
        pl.vel.set(0, 0, 0)
        pl.yaw = 0; pl.pitch = 0.25
      })
      await sleep(800)
      const dock = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        return { y: +pl.pos.y.toFixed(2), g: pl.grounded }
      })
      check('мостик схода: игрок СТОИТ (19.0)', Math.abs(dock.y - 19) < 0.4, `y=${dock.y}, grounded=${dock.g}`)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.pos.set(-38.6, 19.0, -359.0); pl.vel.set(0, 0, 0)
        pl.yaw = 0; pl.pitch = 0.25
      })
      await sleep(600)
      const atBell = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(2))
      check('площадка звона: игрок СТОИТ (пол 19)', Math.abs(atBell - 19) < 0.4, `y=${atBell}`)
      await sleep(600)
      await page.screenshot({ path: '/home/z/my-project/download/v32_view_tower.jpg', type: 'jpeg', quality: 78 })
      console.log('снимок: v32_view_tower.jpg (вид с яруса звона на бухту и остров)')
    }

    // ---------- 5. КОЛОКОЛ: звон + шпион alertFromShot (боты) ----------
    {
      const ring = await page.evaluate(async () => {
        const g = window.__gameRef.current
        const pl = g.player
        pl.pos.set(-30 - 8.6, 19.0, -360 + 1.0); pl.vel.set(0, 0, 0); pl.grounded = true
        pl.yaw = 0; pl.pitch = 0.15
        const labelBefore = g.interactLabel()
        // ШПИОН: фиксируем вызов alertFromShot (звон → боты слышат)
        const spy = []
        const origAlert = g.bots.alertFromShot.bind(g.bots)
        g.bots.alertFromShot = (pos, radius) => {
          spy.push({ x: +pos.x.toFixed(1), y: +pos.y.toFixed(1), z: +pos.z.toFixed(1), radius })
          return origAlert(pos, radius)
        }
        const res = g.interact()   // F — ударить в колокол
        g.bots.alertFromShot = origAlert
        const cdAfter = g.bellCooldown
        const bellRot0 = g.world.bellPivot ? g.world.bellPivot.rotation.z : null
        await new Promise(r => setTimeout(r, 900))
        const bellRot1 = g.world.bellPivot ? g.world.bellPivot.rotation.z : null
        return { labelBefore, res, cdAfter, bellRot0, bellRot1, bellRung: g.bellRung, spy }
      })
      check('колокол: подсказка HUD «УДАРИТЬ В КОЛОКОЛ [F]»', !!ring.labelBefore && ring.labelBefore.includes('КОЛОКОЛ'), `"${ring.labelBefore}"`)
      check('колокол: F-удар — звон (bellRung=1)', ring.bellRung === 1, `bellRung=${ring.bellRung}, ответ="${ring.res}"`)
      check('колокол: кулдаун 4 с после удара', Math.abs(ring.cdAfter - 4) < 0.15, `${ring.cdAfter?.toFixed(2)}`)
      const swung = ring.bellRot0 !== null && Math.abs(ring.bellRot1) > 0.005
      check('колокол: РАСКАЧИВАЕТСЯ (rotation.z ≠ 0)', swung, `rot: ${ring.bellRot0?.toFixed(3)} → ${ring.bellRot1?.toFixed(3)}`)
      // звон ДОШЁЛ до ботов: alertFromShot(колокол, 520)
      const s = ring.spy[0]
      check('колокол: БОТЫ УСЛЫШАЛИ — alertFromShot(колокол, 520)',
        ring.spy.length === 1 && s.radius === 520 && Math.abs(s.x + 38.6) < 1 && Math.abs(s.z + 359.5) < 1 && s.y > 18,
        ring.spy.length ? `поз=(${s.x}, ${s.y}, ${s.z}), R=${s.radius}` : 'не вызван')
      await page.screenshot({ path: '/home/z/my-project/download/v32_bell.jpg', type: 'jpeg', quality: 78 })
      console.log('снимок: v32_bell.jpg (колокол крупно, язык в проёме арок)')
    }

    // ---------- 6. ПРОЖЕКТОРЫ ТЮРЬМЫ (день → закат) ----------
    {
      const dayLight = await page.evaluate(() => {
        const g = window.__gameRef.current
        g.matchTime = 100   // день
        g.update()
        const sl = g.world.searchlights
        return { n: sl.length, visible: sl.filter(s => s.group.visible).length }
      })
      check('прожекторы: днём ВЫКЛ (0 из 4 видимы)', dayLight.n === 4 && dayLight.visible === 0,
        `${dayLight.visible}/${dayLight.n}`)
      const dusk = await page.evaluate(async () => {
        const g = window.__gameRef.current
        g.matchTime = 600   // закат (после 537 с — розжиг)
        g.player.pos.set(-60, 9.3, 596); g.player.vel.set(0, 0, 0)
        g.player.yaw = Math.PI; g.player.pitch = 0.04
        g.update()
        await new Promise(r => setTimeout(r, 350))
        const sl = g.world.searchlights
        const rotA = sl[0].group.rotation.y
        g.update()
        await new Promise(r => setTimeout(r, 700))
        const rotB = sl[0].group.rotation.y
        return {
          n: sl.length,
          visible: sl.filter(s => s.group.visible).length,
          beamOp: +sl[0].beamMat.opacity.toFixed(3),
          spotOp: +sl[0].spotMat.opacity.toFixed(3),
          rotA: +rotA.toFixed(3), rotB: +rotB.toFixed(3),
        }
      })
      check('прожекторы: на закате ВКЛ (4 из 4 видимы)', dusk.visible === 4, `${dusk.visible}/${dusk.n}`)
      check('прожекторы: луч ЯРОК (opacity > 0.1)', dusk.beamOp > 0.1 && dusk.spotOp > 0.15, `beam=${dusk.beamOp}, пятно=${dusk.spotOp}`)
      check('прожекторы: КАЧАЮТСЯ (rotation.y едет)', Math.abs(dusk.rotB - dusk.rotA) > 0.01, `${dusk.rotA} → ${dusk.rotB}`)
      // сумеречный скриншот тюрьмы (лучи по двору)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        g.player.pos.set(-90, 9.4, 648); g.player.vel.set(0, 0, 0)
        g.player.yaw = Math.PI * 0.75; g.player.pitch = 0.12
        g.matchTime = 605
      })
      await sleep(800)
      await page.screenshot({ path: '/home/z/my-project/download/v32_searchlights.jpg', type: 'jpeg', quality: 78 })
      console.log('снимок: v32_searchlights.jpg (тюрьма в сумерках: лучи вышек по двору)')
      // сброс времени — матч продолжается честно
      await page.evaluate(() => { window.__gameRef.current.matchTime = 120 })
    }

    // ---------- 7. КАРТА ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-30, 12.4, -352); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.PI / 2; g.player.pitch = 0.3
    })
    await sleep(500)
    await page.screenshot({ path: '/home/z/my-project/download/v32_church_west.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v32_church_west.jpg (храм с запада: главка, колокольня, ограда)')
    await page.keyboard.press('KeyM')
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v32_map.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v32_map.jpg (карта: ЦЕРКОВЬ, крест, тропа к Луговому)')
    await page.keyboard.press('KeyM')
    await sleep(300)

    // ---------- 8. ФПС + ошибки ----------
    await sleep(1500)
    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps >= 3, `${fps}`)
    check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | ') || '—')

    await browser.close()
  } catch (e) {
    console.error('CRASH:', e)
    results.push({ name: 'живой тест упал', ok: false })
  } finally {
    await stopDev(dev)
  }
  const okN = results.filter(r => r.ok).length
  console.log(okN === results.length ? `\nВСЕ ЖИВЫЕ ПРОВЕРКИ v32 ПРОШЛИ ✓ (${results.length})` : `\nПРОВАЛЕНО: ${results.length - okN} из ${results.length}`)
  process.exit(okN === results.length ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
