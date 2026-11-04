// ============================================================
// v31 «ЗАСОВ»: живые проверки ТЮРЬМЫ «ЮЖНАЯ» + АРБАЛЕТА «ЕГЕРЬ».
//  1. Мир собирается, десант, 0 ошибок
//  2. Периметр/вышки/плац: телепорты + снимки
//  3. КОРПУС КАМЕР: коридор, решётки, нары
//  4. АРСЕНАЛ: фирменный лут — арбалет + болты
//  5. АРБАЛЕТ: подбор → в руках → ВЫСТРЕЛ → болт летит →
//     ЗАЛИПАЕТ в стене → ПОДБИРАЕТСЯ обратно (+1 болт)
//  6. Вышка: игрок стоит на платформе 7.86
//  7. КАРТА: слой тюрьмы + Р-20
//  8. ФПС, 0 ошибок
// Запуск: bun scripts/v31_live.js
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
  const log = fs.openSync('/tmp/v31_dev.log', 'w')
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

    // ---------- 1. ЛУТ АРСЕНАЛА ----------
    // (арсенал тюрьмы: мир (-39, 627); военный тир может роллить
    // арбалет и на радиостанции — фильтруем по позиции)
    const lootInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const near = (e, x, z, r) => Math.hypot(e.mesh.position.x - x, e.mesh.position.z - z) < r
      const cw = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, -39, 627, 10))
      const bl = g.loot.entities.find(x => x.item.kind === 'ammo' && x.item.id === 'bolt' && near(x, -39, 627, 10))
      return {
        cw: !!cw, cwX: cw?.mesh?.position?.x, cwZ: cw?.mesh?.position?.z,
        bl: !!bl, blAmt: bl?.item?.amount,
      }
    })
    check('лут: АРБАЛЕТ на стойке арсенала', lootInfo.cw, `(${lootInfo.cwX?.toFixed(0)}, ${lootInfo.cwZ?.toFixed(0)})`)
    check('лут: БОЛТЫ на верстаке (пачка 8)', lootInfo.bl && lootInfo.blAmt === 8, `amount=${lootInfo.blAmt}`)

    // ---------- 2. ВОРОТА (подъезд по Р-20 с севера) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-60, 9.2, 560); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI; pl.pitch = 0.1
    })
    await sleep(900)
    const hOut = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(1))
    check('ворота: асфальт Р-20 подходит (игрок на дороге)', hOut > 5 && hOut < 12, `y=${hOut}`)
    await page.screenshot({ path: '/home/z/my-project/download/v31_gate.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_gate.jpg (подъезд: стена, ворота, табличка ИТК-9, КПП)')

    // ---------- 3. ПЛАЦ ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-48, 9.4, 617); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = -1.9; pl.pitch = 0.07
    })
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v31_yard.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_yard.jpg (плац: флагшток, разметка, вышки, корпус)')

    // ---------- 4. ВЫШКА (игрок на платформе 7.86) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-88, 16.9, 598); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0.9; pl.pitch = -0.02
    })
    await sleep(900)
    const hDeck = await page.evaluate(() => +window.__gameRef.current.player.pos.y.toFixed(1))
    check('вышка: игрок стоит на платформе (16.86)', Math.abs(hDeck - 16.9) < 0.8, `y=${hDeck}`)
    await page.screenshot({ path: '/home/z/my-project/download/v31_tower.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_tower.jpg (с вышки через парапет: двор, прожектор)')

    // ---------- 5. КОРПУС КАМЕР (коридор) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-60, 9.5, 634); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = -Math.PI / 2; pl.pitch = 0.05
    })
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v31_cells.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_cells.jpg (коридор: решётки камер, нары)')

    // ---------- 6. АРСЕНАЛ ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-40, 9.5, 634); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI / 2 + 0.35; pl.pitch = 0.05
    })
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v31_arsenal.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_arsenal.jpg (арсенал: стойка, арбалет, сейф)')

    // ---------- 7. АРБАЛЕТ: подбор → руки → выстрел → залип → обратный подбор ----------
    const pickupRes = await page.evaluate(() => {
      const g = window.__gameRef.current
      const near = (e, x, z, r) => Math.hypot(e.mesh.position.x - x, e.mesh.position.z - z) < r
      const e = g.loot.entities.find(x => x.item.kind === 'weapon' && x.item.id === 'crossbow' && near(x, -39, 627, 10))
      if (!e) return null
      const pl = g.player
      pl.pos.set(e.mesh.position.x, e.mesh.position.y + 0.9, e.mesh.position.z - 0.6); pl.vel.set(0, 0, 0)
      const label = pl.pickup(e, g.loot)
      const slot = pl.inv.slots.find(s => s.weaponId === 'crossbow')
      return { label, has: !!slot, mag: slot?.mag ?? -1 }
    })
    check('подбор: АРБАЛЕТ в инвентаре', !!pickupRes && pickupRes.has, `label="${pickupRes?.label}"`)
    // болты в запас + заряжаем
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.ammo['bolt'] = (pl.inv.ammo['bolt'] || 0) + 8
      const idx = pl.inv.slots.findIndex(s => s.weaponId === 'crossbow')
      pl.switchSlot(idx)
      pl.inv.slots[idx].mag = 1
    })
    await sleep(700)
    await page.screenshot({ path: '/home/z/my-project/download/v31_crossbow.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_crossbow.jpg («Егерь» в руках: дуга, болт на направляющей)')

    // выстрел в СТЕНУ (не по оси ворот! x=-70 — западный сегмент
    // северной стены) с 5 м — залипание + подбор.
    // (headless-софтрендер: ~2-8 кадров/с при капе dt 0.05 —
    // далёкий выстрел не успевает долететь за разумное время)
    const shot = await page.evaluate(async () => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-70, 9.3, 599); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0; pl.pitch = 0.02
      const idx = pl.inv.slots.findIndex(s => s.weaponId === 'crossbow')
      const magBefore = pl.inv.slots[idx].mag
      const boltsBefore = (g).bolts.length
      const lootBoltsBefore = g.loot.entities.filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt').length
      pl.fireCooldown = 0
      const fired = pl.tryFire()
      await new Promise(r => setTimeout(r, 1600))
      return {
        fired, magBefore, magAfter: pl.inv.slots[idx].mag,
        boltsBefore, boltsAfter: (g).bolts.length,
        lootBoltsBefore,
        lootBoltsAfter: g.loot.entities.filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt').length,
        shots: g.player.stats.shotsFired,
      }
    })
    // с 5 м до стены болт (62 м/с) долетает за ~0.08 с — за 1.6 с
    // он уже не «в полёте», а залип в стене лутом: запуск доказан
    // либо болтом в полёте, либо болтом-лутом у стены (+1).
    const launched = shot.boltsAfter === shot.boltsBefore + 1 ||
      shot.lootBoltsAfter === shot.lootBoltsBefore + 1
    check('выстрел: арбалет стреляет (болт выпущен)', shot.fired && shot.magAfter === shot.magBefore - 1 && launched,
      `mag ${shot.magBefore}→${shot.magAfter}, в полёте ${shot.boltsBefore}→${shot.boltsAfter}, залипло лутом ${shot.lootBoltsBefore}→${shot.lootBoltsAfter}`)
    await sleep(6000)
    const stuck = await page.evaluate(() => {
      const g = window.__gameRef.current
      const flying = (g).bolts.length
      const stuckEnts = g.loot.entities.filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt')
      // залипший — ближайший к северной стене (z≈594)
      const nearWall = stuckEnts.filter(e => Math.abs(e.mesh.position.z - 594) < 4)
      const last = nearWall[nearWall.length - 1] ?? stuckEnts[stuckEnts.length - 1]
      return { flying, n: stuckEnts.length, nearWall: nearWall.length, x: last?.mesh?.position?.x, y: last?.mesh?.position?.y, z: last?.mesh?.position?.z }
    })
    check('залип: болт в стене стал лутом (в полёте 0)', stuck.flying === 0 && stuck.nearWall >= 1,
      `у стены=${stuck.nearWall}, позиция=(${stuck.x?.toFixed(0)}, ${stuck.y?.toFixed(1)}, ${stuck.z?.toFixed(0)})`)
    // обратный подбор залипшего болта
    const repick = await page.evaluate(() => {
      const g = window.__gameRef.current
      const ents = g.loot.entities.filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt')
      const nearWall = ents.filter(e => Math.abs(e.mesh.position.z - 594) < 4)
      const e = nearWall[nearWall.length - 1] ?? ents[ents.length - 1]
      if (!e) return null
      const pl = g.player
      const before = pl.inv.ammo['bolt']
      pl.pos.set(e.mesh.position.x, e.mesh.position.y + 0.8, e.mesh.position.z + 0.6); pl.vel.set(0, 0, 0)
      const label = pl.pickup(e, g.loot)
      return { label, before, after: pl.inv.ammo['bolt'] }
    })
    check('подбор: залипший болт вернулся в запас (+1)', !!repick && repick.after === repick.before + 1,
      `${repick?.before} → ${repick?.after} (${repick?.label})`)
    await page.screenshot({ path: '/home/z/my-project/download/v31_bolt_wall.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v31_bolt_wall.jpg (место залипания болта у северной стены)')

    // ---------- 8. КАРТА ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-60, 9.3, 620); pl.vel.set(0, 0, 0)
    })
    await sleep(600)
    await page.keyboard.press('KeyM')
    await sleep(1200)
    await page.screenshot({ path: '/home/z/my-project/download/v31_map.jpg', type: 'jpeg', quality: 76 })
    await page.keyboard.press('KeyM')
    console.log('снимок: v31_map.jpg (карта: периметр тюрьмы, вышки, Р-20)')

    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
    await browser.close()
  } finally {
    await stopDev(dev)
  }
  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v31 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
