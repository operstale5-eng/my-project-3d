// ============================================================
// v42_verify.js — контрольные пересъёмы ПОСЛЕ фиксов + проверка
// фауны (стада/кабаны живы, ИИ реагирует) + вода у горизонта
// Запуск: node scripts/v42_verify.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v42v'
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
    g.player.viewModel.scale.set(0, 0, 0)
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

  // ---- ФАУНА: логическая проверка ----
  const faunaInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.fauna
    if (!f) return { error: 'нет fauna' }
    const deer = f.animals.filter(a => a.kind === 'deer')
    const boar = f.animals.filter(a => a.kind === 'boar')
    return {
      total: f.animals.length,
      deer: deer.length, boar: boar.length,
      alive: f.animals.filter(a => a.alive).length,
      herds: deer.map(a => `(${a.pos.x.toFixed(0)},${a.pos.z.toFixed(0)})`).slice(0, 4),
      boars: boar.map(a => `(${a.pos.x.toFixed(0)},${a.pos.z.toFixed(0)})`),
      states: f.animals.map(a => a.state).join(','),
    }
  })
  console.log('ФАУНА:', JSON.stringify(faunaInfo, null, 1))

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
      pl.viewModel.scale.set(0, 0, 0)
    }, 33)
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const snap = async n => {
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 })
    console.log('снимок: ' + n)
  }

  // ---- Луговое перекрёсток: столба больше нет? ----
  await look(-180, 20, -140, -180, 16, -180); await snap('lugovoe_cross_fixed')
  // ---- Пилорама: брёвна не на асфальте ----
  await look(-370, 20, 90, -390, 14, 120); await snap('pil_logs_fixed')
  // ---- Порт: коробки нет на въезде ----
  await look(520, 18, 120, 545, 6, 90); await snap('port_gate_fixed')
  // ---- Центральный: перекрёсток чист ----
  await look(10, 24, 10, -10, 20, -10); await snap('central_cross_fixed')
  // ---- Вода у горизонта (муар?) ----
  await look(700, 14, 140, 780, 0, 180); await snap('water_horizon_fixed')
  // ---- ОЛЕНЬЕ СТАДО у (-300,40) ----
  const deer = await page.evaluate(() => {
    const f = window.__gameRef.current.fauna
    const d = f.animals.find(a => a.kind === 'deer' && a.alive)
    return d ? { x: d.pos.x, y: d.pos.y, z: d.pos.z } : null
  })
  if (deer) {
    await look(deer.x + 14, deer.y + 4, deer.z + 14, deer.x, deer.y + 1, deer.z)
    await snap('deer_herd')
    // тест испуга: подойти на 15 м
    const st0 = await page.evaluate(() => window.__gameRef.current.fauna.animals.filter(a => a.kind === 'deer').map(a => a.state).join(','))
    await look(deer.x + 10, deer.y + 1.8, deer.z + 10, deer.x, deer.y + 1, deer.z)
    await sleep(2500)
    const st1 = await page.evaluate(() => window.__gameRef.current.fauna.animals.filter(a => a.kind === 'deer').map(a => a.state).join(','))
    console.log('олени: было [', st0, '] → при подходе [', st1, ']')
    await snap('deer_flee')
  }
  // ---- КАБАН: таран? ----
  const boar = await page.evaluate(() => {
    const f = window.__gameRef.current.fauna
    const b = f.animals.find(a => a.kind === 'boar' && a.alive)
    return b ? { x: b.pos.x, y: b.pos.y, z: b.pos.z } : null
  })
  if (boar) {
    await look(boar.x + 6, boar.y + 2.5, boar.z + 6, boar.x, boar.y + 0.5, boar.z)
    await snap('boar_idle')
    // подойти вплотную — должен атаковать
    let hpBefore = null
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = dmg => { window.__boarHit = (window.__boarHit || 0) + dmg; return dmg }
    })
    await look(boar.x + 4, boar.y + 1.8, boar.z + 4, boar.x, boar.y + 0.5, boar.z)
    await sleep(4000)
    const hit = await page.evaluate(() => window.__boarHit || 0)
    const stB = await page.evaluate(() => window.__gameRef.current.fauna.animals.filter(a => a.kind === 'boar').map(a => a.state).join(','))
    console.log('кабан: состояние [', stB, '] урон игроку:', hit)
  }

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
