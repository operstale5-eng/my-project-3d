// ============================================================
// v30 «ВЕТЕР»: живые проверки ветропарка «СЕВЕРНЫЙ» + САЙГА-12К.
//  1. Мир собирается, десант
//  2. Роторы КРУТЯТСЯ: угол каждой турбины едет (2 сэмпла)
//  3. Плато 13 м, турбины на месте
//  4. Фирменный лут: САЙГА-12К на верстаке мастерской → подбор
//     → в руках → ВЫСТРЕЛ (магазин тратится)
//  5. СКРИНШОТЫ: ряд турбин с юга, с платформы 26.4 м, с пляжа,
//     мастерская, подстанция, «Вихрь» в руках, карта
//  6. ФПС, 0 ошибок
// Запуск: bun scripts/v30_live.js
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
  const log = fs.openSync('/tmp/v30_dev.log', 'w')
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
      hide(); setInterval(hide, 2000)
    })

    // ---------- 1. МИР: турбины/плато ----------
    const worldInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const t = g.world.turbines || []
      return {
        n: t.length,
        spins: t.map(x => +(x.userData.spin || 0).toFixed(2)),
      }
    })
    check('мир: 5 роторов-групп в WorldData', worldInfo.n === 5, `n=${worldInfo.n}`)
    check('мир: спины заданы (0.3..0.6)', worldInfo.spins.length === 5 && worldInfo.spins.every(s => s >= 0.3 && s <= 0.6),
      worldInfo.spins.join('/'))

    // роторы крутятся: 2 сэмпла через 1.2 с
    const rot1 = await page.evaluate(() => window.__gameRef.current.world.turbines.map(t => +t.rotation.z.toFixed(3)))
    await sleep(1200)
    const rot2 = await page.evaluate(() => window.__gameRef.current.world.turbines.map(t => +t.rotation.z.toFixed(3)))
    const moved = rot1.map((a, i) => Math.abs(rot2[i] - a) > 0.01)
    check('роторы: все 5 крутятся (угол едет за 1.2 с)', moved.every(Boolean),
      rot1.map((a, i) => (rot2[i] - a).toFixed(2)).join('/'))

    // телепорт на плато (южнее ряда — вид на турбины)
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-15, 13.2, -505); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 1.15; pl.pitch = 0.12
    })
    await sleep(900)
    const hPlato = await page.evaluate(() => {
      const g = window.__gameRef.current
      return +g.player.pos.y.toFixed(1)
    })
    check('плато: игрок стоит на 13 м', Math.abs(hPlato - 13.2) < 0.6, `y=${hPlato}`)
    await page.screenshot({ path: '/home/z/my-project/download/v30_row.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_row.jpg (ряд турбин с плато, юг)')

    // ---------- 2. С ПЛАТФОРМЫ ФЛАГМАНА (26.4 м) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(42, 39.65, -547); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 1.29; pl.pitch = -0.06
    })
    await sleep(900)
    const hPlat = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(1))
    check('флагман: игрок стоит на площадке 39.4', Math.abs(hPlat - 39.6) < 0.6, `y=${hPlat}`)
    await page.screenshot({ path: '/home/z/my-project/download/v30_platform.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_platform.jpg (сервисная площадка 26.4 м — вид вдоль ряда)')

    // ---------- 3. С ПЛЯЖА (север, снизу вверх) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(42, 3.2, -628); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI; pl.pitch = 0.5
    })
    await sleep(800)
    await page.screenshot({ path: '/home/z/my-project/download/v30_beach.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_beach.jpg (турбина Т3 с пляжа, снизу вверх)')

    // ---------- 4. МАСТЕРСКАЯ + ПОДСТАНЦИЯ ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(5, 13.3, -537); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI; pl.pitch = 0.05
    })
    await sleep(800)
    await page.screenshot({ path: '/home/z/my-project/download/v30_shed.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_shed.jpg (мастерская: роль-ворота, бочки)')
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-13, 13.3, -531); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI / 2; pl.pitch = 0.1
    })
    await sleep(800)
    await page.screenshot({ path: '/home/z/my-project/download/v30_substation.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_substation.jpg (подстанция: трансформаторы, знак)')

    // ---------- 5. САЙГА-12К: лут → подбор → выстрел ----------
    const lootInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const e = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'saiga12')
      return { found: !!e, x: e?.mesh?.position?.x ?? e?.x, z: e?.mesh?.position?.z ?? e?.z }
    })
    check('лут: «ВИХРЬ» на верстаке заспавнен', lootInfo.found, `(${lootInfo.x?.toFixed(0)}, ${lootInfo.z?.toFixed(0)})`)
    const pickupRes = await page.evaluate(() => {
      const g = window.__gameRef.current
      const e = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'saiga12')
      if (!e) return null
      const pl = g.player
      pl.pos.set(3, 14.3, -526); pl.vel.set(0, 0, 0)
      const label = pl.pickup(e, g.loot)
      const slot = pl.inv.slots.find(s => s.weaponId === 'saiga12')
      return { label, has: !!slot, mag: slot?.mag ?? -1, active: pl.inv.activeSlot }
    })
    check('подбор: «ВИХРЬ» в инвентаре (магазин 8)', !!pickupRes && pickupRes.has && pickupRes.mag === 8,
      `label="${pickupRes?.label}", mag=${pickupRes?.mag}`)
    // патроны + выстрел (полуавто: прямой вызов tryFire — как ЛКМ;
    // автогонь в GameShell требует pointer lock, которого нет в headless)
    const shot = await page.evaluate(async () => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.ammo['12g'] = (pl.inv.ammo['12g'] || 0) + 30
      // активировать слот с сайгой
      const idx = pl.inv.slots.findIndex(s => s.weaponId === 'saiga12')
      pl.switchSlot(idx)
      await new Promise(r => setTimeout(r, 450))
      const magBefore = pl.inv.slots[idx].mag
      let fired = 0
      for (let k = 0; k < 3; k++) {
        pl.fireCooldown = 0
        if (pl.tryFire()) fired++
        await new Promise(r => setTimeout(r, 380))
      }
      const magAfter = pl.inv.slots[idx].mag
      return { magBefore, magAfter, fired, weapon: pl.inv.slots[pl.inv.activeSlot].weaponId }
    })
    check('выстрел: полуавто тратит магазин (3 выстрела)', shot.magAfter < shot.magBefore && shot.fired === 3,
      `${shot.magBefore} → ${shot.magAfter}, выстрелов=${shot.fired} (active=${shot.weapon})`)
    await sleep(600)
    await page.screenshot({ path: '/home/z/my-project/download/v30_saiga.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v30_saiga.jpg («Вихрь» в руках у мастерской)')

    // ---------- 6. КАРТА ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(40, 13.3, -555); pl.vel.set(0, 0, 0)
    })
    await sleep(600)
    await page.keyboard.press('KeyM')
    await sleep(1200)
    await page.screenshot({ path: '/home/z/my-project/download/v30_map.jpg', type: 'jpeg', quality: 76 })
    await page.keyboard.press('KeyM')
    console.log('снимок: v30_map.jpg (карта: вертушки + Р-19 + подпись)')

    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
    await browser.close()
  } finally {
    await stopDev(dev)
  }
  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v30 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
