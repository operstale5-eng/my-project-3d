// ============================================================
// v40 «ЗАБОР» — ЖИВАЯ дефектовка (Playwright):
//  1) СТЕНА работает: игрок НЕ проходит сквозь забор фермы (север)
//     и базы (восток) — упирается в полотно
//  2) ВОРОТА НА ТРАССАХ работают: игрок ПРОХОДИТ сквозь проёмы
//     (Р-18 → восток фермы, Центральный → север фермы, юг базы)
//  3) меши заборов в сцене есть (батчи бетона/дерева)
//  4) снимки «ПОСЛЕ» с тех же точек, что «ДО» + ворота
//  5) 0 ошибок страницы
// Запуск: node scripts/v40_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v40'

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
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(600)

  let pass = 0, fail = 0
  const check = (name, ok, extra = '') => {
    if (ok) pass++; else fail++
    console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  }

  // ---- детерминированная «прогулка»: часы движка под контролем,
  //      отрисовка выключена (logic-only — иначе софтверный WebGL
  //      делает 50 тяжёлых кадров внутри evaluate) ----
  const walk = (o) => page.evaluate((o) => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(o.x, o.y, o.z); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = o.yaw; pl.pitch = 0; pl.freeYaw = 0
    pl.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < o.steps; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
    pl.keys['KeyW'] = false
    return { x: +pl.pos.x.toFixed(2), z: +pl.pos.z.toFixed(2), state: pl.state }
  }, o)

  // 1. СТЕНА фермы (север, z=128): снаружи (z=124) на юг — блок
  {
    const r = await walk({ x: 60, y: 18.3, z: 124, yaw: Math.PI, steps: 40 })
    check('стена фермы (север): игрок УПЁРСЯ, внутрь не прошёл', r.z < 127.9 && r.z > 126.5, `z=${r.z} (старт 124, забор 128)`)
  }
  // 2. ВОРОТА фермы на трассу Центрального (север, x≈28.4): проход
  {
    const r = await walk({ x: 28.4, y: 18.3, z: 124, yaw: Math.PI, steps: 50 })
    check('ворота фермы (север, трасса): игрок ПРОШЁЛ внутрь', r.z > 131, `z=${r.z} (забор 128)`)
  }
  // 3. СТЕНА базы (восток, x=155): снаружи (x=159) на запад — блок
  {
    const r = await walk({ x: 159, y: 23.1, z: -166, yaw: Math.PI / 2, steps: 40 })
    check('стена базы (восток): игрок УПЁРСЯ, внутрь не прошёл', r.x > 155.0 && r.x < 156.5, `x=${r.x} (старт 159, забор 155)`)
  }
  // 4. ВОРОТА базы на трассу (юг, x≈19.3): снаружи (z=-40) на север — проход
  {
    const r = await walk({ x: 19.3, y: 26.1, z: -40, yaw: 0, steps: 50 })
    check('ворота базы (юг, трасса): игрок ПРОШЁЛ внутрь', r.z < -50, `z=${r.z} (забор -45)`)
  }
  // 5. ВОРОТА фермы Р-18 (восток, z≈179): снаружи (x=96) на запад — проход
  {
    const r = await walk({ x: 96, y: 8.7, z: 179, yaw: Math.PI / 2, steps: 50 })
    check('ворота фермы (восток, Р-18): игрок ПРОШЁЛ внутрь', r.x < 88.5, `x=${r.x} (забор 92)`)
  }

  // 6. меши заборов в сцене: батчи (320-м чанки) с материалами забора;
  //    проверяем ПРОТЯЖЁННОСТЬ геометрии (сколько геометрии — столько
  //    забора), а не количество мешей
  {
    const n = await page.evaluate(() => {
      let concrete = null, wood = null
      const add = (bb, box) => {
        if (!bb) return box
        bb.min.x = Math.min(bb.min.x, box.min.x); bb.min.z = Math.min(bb.min.z, box.min.z)
        bb.max.x = Math.max(bb.max.x, box.max.x); bb.max.z = Math.max(bb.max.z, box.max.z)
        bb.verts += box.verts
        return bb
      }
      window.__gameRef.current.scene.traverse(o => {
        const m = o
        if (!m.isMesh || !m.material || !m.material.color) return
        const hex = m.material.color.getHex()
        if (hex !== 0x6b6b60 && hex !== 0x8a7a5a) return
        m.geometry.computeBoundingBox()
        const bb = m.geometry.boundingBox
        const info = { min: { x: bb.min.x, z: bb.min.z }, max: { x: bb.max.x, z: bb.max.z }, verts: m.geometry.attributes.position.count }
        if (hex === 0x6b6b60) concrete = add(concrete, info)
        else wood = add(wood, info)
      })
      const span = b => b ? { dx: +(b.max.x - b.min.x).toFixed(1), dz: +(b.max.z - b.min.z).toFixed(1), verts: b.verts } : null
      return { concrete: span(concrete), wood: span(wood) }
    })
    // забор базы 190×190 м, фермы 104×104 м; бокс = 24 вершины
    const ok = n.concrete && n.concrete.dx >= 185 && n.concrete.dz >= 185 && n.concrete.verts >= 8000
      && n.wood && n.wood.dx >= 100 && n.wood.dz >= 100 && n.wood.verts >= 5000
    check('геометрия: забор базы 190×190+ м и фермы 104×104+ м в сцене', ok, JSON.stringify(n))
  }

  // ---- 7. снимки «ПОСЛЕ» (те же точки, что ДО) + ворота ----
  const cam = (x, y, z, yaw, pitch) => page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = yaw; pl.pitch = pitch; pl.freeYaw = 0
      g.update()
    }, [x, y, z, yaw, pitch])
  const snap = async n => { await sleep(1600); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  await cam(99, 22, 168, 0.2, -0.14); await snap('farm_east_after')
  await cam(102, 13, 242, -2.35, -0.12); await snap('farm_corner_after')
  await cam(162, 24, -166, 0.2, -0.12); await snap('mil_east_after')
  await cam(163, 22, -243, -2.3, -0.12); await snap('mil_corner_after')
  // ворота на трассах: Р-18 входит в ферму с востока
  await cam(98, 10.8, 179, Math.PI / 2 + 0.1, -0.06); await snap('farm_gate_r18')
  // КПП базы на трассе (юг)
  await cam(19.3, 29, -36, 0, -0.08); await snap('mil_gate_road')
  // северные ворота базы с «шахматкой»
  await cam(60, 29, -243, Math.PI, -0.1); await snap('mil_gate_north')
  // юг фермы: калитка
  await cam(40, 20, 236, Math.PI, -0.08); await snap('farm_gate_south')

  console.log(`\nИТОГ: ${pass} ✓, ${fail} ✗, ошибок страницы: ${errors.length}`)
  if (errors.length) console.log(errors.slice(0, 5))
  await browser.close()
  if (fail > 0 || errors.length > 0) process.exit(1)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
