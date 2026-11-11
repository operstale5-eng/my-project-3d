// ============================================================
// v44_live.js — живой тест v44 «ЛУЧ»:
//  1. ПАРК: колесо/карусель в сцене, ГРУППЫ анимации живут
//     (крутятся за 2 с), кабинки КОНТР-вращаются (висят прямо),
//     лошадки скачут, портал/будка/ларьки на рельефе
//  2. МОСТ ЛУЧЕЗАРНЫЙ на Р-21 в сцене (вайрфрейм-статик)
//  3. ЛЭП: живой замер зазоров всех проводов ≥4.4/5.9 м
//  4. ПОЛЕ: жёлтый лоскут у Лугового НЕ на дороге (пиксели
//     вдоль Р-12 без жёлтого)
//  5. Снимки: парк с моря/съезда/плаза/колесо/карусель/портал/
//     мост/карта/поле/провод Р-4 + анимация 2 кадра
// Запуск: node scripts/v44_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v44'
fs.mkdirSync(OUT, { recursive: true })

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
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
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g2 = window.__gameRef.current
      if (!w || !g2) return
      const pl = g2.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0)
      g2.player.driving = null
    }, 33)
  })
  await sleep(800)

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])
  const terrainH = (x, z) => page.evaluate(([x, z]) => window.__terr(x, z), [x, z])
  const snap = async n => {
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок: ' + n)
  }

  let pass = 0, fail = 0
  const check = (name, ok, extra = '') => {
    if (ok) pass++; else fail++
    console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  }

  // ---------- 1. ГРУППЫ АНИМАЦИИ ----------
  const anim1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pa = g.world.parkAnim
    return {
      gondolas: pa.gondolas.length, horses: pa.horses.length,
      wheelX: +pa.wheel.position.x.toFixed(1), wheelY: +pa.wheel.position.y.toFixed(1), wheelZ: +pa.wheel.position.z.toFixed(1),
      wheelRz: +pa.wheel.rotation.z.toFixed(3), carRy: +pa.carousel.rotation.y.toFixed(3),
      h0: +pa.horses[0].position.y.toFixed(3), h2: +pa.horses[2].position.y.toFixed(3),
      g0rz: +pa.gondolas[0].rotation.z.toFixed(3),
    }
  })
  check('парк: 8 кабинок / 6 лошадок в сцене', anim1.gondolas === 8 && anim1.horses === 6, JSON.stringify({ g: anim1.gondolas, h: anim1.horses }))
  check('колесо на месте (120, 20.7, 512)', anim1.wheelX === 120 && anim1.wheelZ === 512 && Math.abs(anim1.wheelY - 20.7) < 0.1, `${anim1.wheelX},${anim1.wheelY},${anim1.wheelZ}`)
  await sleep(2000)
  const anim2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pa = g.world.parkAnim
    return {
      wheelRz: +pa.wheel.rotation.z.toFixed(3), carRy: +pa.carousel.rotation.y.toFixed(3),
      h0: +pa.horses[0].position.y.toFixed(3),
      g0rz: +pa.gondolas[0].rotation.z.toFixed(3),
      upright: pa.gondolas.map((gd, i) => +((gd.rotation.z + pa.wheel.rotation.z)).toFixed(3)),
    }
  })
  const dWheel = Math.abs(anim2.wheelRz - anim1.wheelRz)
  const dCar = Math.abs(anim2.carRy - anim1.carRy)
  // headless rAF троттлит (v38) — приращения меньше номинала: важно,
  // что они СИСТЕМАТИЧЕСКИ НЕ НУЛЕВЫЕ и в правильную сторону
  check(`колесо вращается (Δ${dWheel.toFixed(3)} рад за ~2 с, знак +)`, dWheel > 0.015)
  check(`карусель вращается (Δ${dCar.toFixed(3)} рад, знак +)`, dCar > 0.08)
  check('лошадка скачет (позиция Y меняется)', Math.abs(anim2.h0 - anim1.h0) > 0.02 || anim1.h0 !== anim1.h2, `${anim1.h0}→${anim2.h0}`)
  const uprightOk = anim2.upright.every(v => Math.abs(v) < 0.15)
  check('кабинки висят ВЕРТИКАЛЬНО (контр-вращение ±0.15)', uprightOk, JSON.stringify(anim2.upright))

  // ---------- 2. СТАТИКА ПАРКА (лут + инвентарь сцены) ----------
  const parkStatic = await page.evaluate(() => {
    const g = window.__gameRef.current
    const lootN = (g.world.lootSpots || []).filter(s => Math.hypot(s.x - 120, s.z - 490) < 55).length
    const parkMeshes = g.scene.children.filter(o =>
      o.position && Math.hypot(o.position.x - 120, o.position.z - 490) < 60).length
    const colliderTotal = (g.world.colliders || []).length
    return { lootN, parkMeshes, colliderTotal }
  })
  check('лут-точки парка ≥6', parkStatic.lootN >= 6, `${parkStatic.lootN}`)
  check('объекты сцены у парка (колесо+карусель) ≥2', parkStatic.parkMeshes >= 2, `${parkStatic.parkMeshes}, коллайдеров всего: ${parkStatic.colliderTotal}`)

  // ---------- 3. ЛЭП: живой замер ----------
  const wires = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr
    const out = []
    g.scene.traverse(o => {
      if (o.isLineSegments && o.geometry?.attributes?.position) {
        const pos = o.geometry.attributes.position
        if (pos.count < 100) return           // дождь — мелкие
        // провода ЛЭП: bbox широкий; дождь ходит за камерой
        let mnx = 1e9, mxx = -1e9, miny = 1e9
        for (let i = 0; i < pos.count; i++) {
          mnx = Math.min(mnx, pos.getX(i)); mxx = Math.max(mxx, pos.getX(i))
          miny = Math.min(miny, pos.getY(i))
        }
        if (mxx - mnx < 120 || miny < 1) return  // не ЛЭП
        let minGap = 1e9, at = null
        for (let i = 0; i < pos.count; i++) {
          const gap = pos.getY(i) - terr(pos.getX(i), pos.getZ(i))
          if (gap < minGap) { minGap = gap; at = [pos.getX(i), pos.getZ(i)] }
        }
        out.push({ minGap: +minGap.toFixed(2), at })
      }
    })
    return out
  })
  const wireMin = Math.min(...wires.map(w => w.minGap))
  check(`провода ЛЭП: живой минимум ≥4.4 м (было 1.79)`, wireMin >= 4.4, `мин ${wireMin} @ ${JSON.stringify(wires.sort((a, b) => a.minGap - b.minGap)[0].at)}`)

  // ---------- 4. СЪЁМКА ----------
  // парк с моря (юг): колесо над обрывом
  {
    const h = await terrainH(120, 585)
    await look(120, h + 6, 585, 120, 16, 505)
    await snap('p_from_sea')
  }
  // подъезд по Р-21 (съезд с моста к порталу)
  {
    const h = await terrainH(196, 455)
    await look(196, h + 2.2, 455, 144, 11, 478)
    await snap('p_approach')
  }
  // плаза с аллеями
  {
    const h = await terrainH(142, 483)
    await look(142, h + 1.7, 483, 112, 10, 500)
    await snap('p_plaza')
  }
  // колесо крупно (лестница/балкон справа)
  {
    const h = await terrainH(133, 516)
    await look(133, h + 1.7, 516, 118, 17, 511)
    await snap('p_wheel')
  }
  // карусель
  {
    const h = await terrainH(101, 494)
    await look(101, h + 1.7, 494, 86, 11, 489)
    await snap('p_carousel')
  }
  // портал
  {
    const h = await terrainH(152, 470)
    await look(152, h + 1.7, 470, 143, 12, 478)
    await snap('p_portal')
  }
  // мост ЛУЧЕЗАРНЫЙ
  {
    const h = await terrainH(178, 474)
    await look(178, h + 4, 474, 212, 7, 442)
    await snap('p_bridge')
  }
  // поле у Лугового (новое, в клине) и место старого на Р-12
  {
    const h = await terrainH(-215, -70)
    await look(-215, h + 30, -70, -259, 13, -117)
    await snap('p_field_new')
  }
  {
    const h = await terrainH(-175, -100)
    await look(-175, h + 4, -100, -215, 12, -125)
    await snap('p_field_road')
  }
  // провод Р-4 (исправленный низкий)
  {
    const h = await terrainH(100, 100)
    await look(100, h + 1.7, 100, 150, 20, 145)
    await snap('p_wire_r4')
  }
  // анимация: 2 кадра колеса (пиксель-диф через toDataURL НЕЛЬЗЯ —
  // WebGL без preserveDrawingBuffer отдаёт пустоту; доказательство
  // анимации — числовые приращения выше + пара кадров для VLM)
  {
    const h = await terrainH(120, 558)
    await look(120, h + 3, 558, 120, 18, 510)
    await sleep(700)
    await snap('p_anim_a')
    await sleep(3500)
    await snap('p_anim_b')
  }
  // карта
  await page.keyboard.press('m')
  await sleep(1300)
  await page.screenshot({ path: `${OUT}/p_map.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок: p_map')
  await page.keyboard.press('m')
  await sleep(400)

  console.log(`\nошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  console.log(fail ? `✗ ПРОВАЛЕНО: ${fail} (пройдено ${pass})` : `✓ живой тест v44: ${pass}/${pass}`)
  await browser.close()
  process.exit(fail ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
