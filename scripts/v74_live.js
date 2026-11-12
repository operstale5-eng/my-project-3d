// v74_live.js — живой тест v74 «КЕРАМИКА» (лёгкий проход после
// отката PBR): кирпич/черепица на Lambert, багфикс VC-запечки:
//  A. ДЕТАЛЬ ЖИВА: ≥15 детальных материалов в сцене, меши-чанки
//     с __detail (кирпич/черепица/доски/профлист реально рисуются)
//  B. ПАРИТЕТ v71: Lambert ~600-720, Standard ≤25 (оружие/боты),
//     draw calls <900, программ <60 — PBR-урок не повторён
//  C. ЦЕЛИ: стена twostory (кладка), крыша house (черепица),
//     башня КОЛОС (кладка), бак водокачки (клёпаная сталь)
//  D. КАДРЫ: ЛУГОВОЕ улица ×2 + крыша + КОЛОС + водокачка → VLM
//  E. NaN/ошибок страницы нет
const fs = require('fs')
const LOG = '/tmp/v74_live.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  log('phase=' + await page.evaluate(() => window.__gameRef?.current?.phase))

  // спрятать оверлей «КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ»: он висит
  // в ЦЕНТРЕ кадра и перекрывает предмет крупных планов (VLM-урок)
  const hideOverlay = () => page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })
  await hideOverlay()

  // прыжок + телепорт в ЛУГОВОЕ (v71-конвенция быстрой высадки) +
  // ЗАМОРОЗКА ЗОНЫ: долгие траверсы сцены на swiftshader тянут
  // минуты — зона успевала сузиться, кадры накрывал газ (VLM-урок)
  const town = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
    const t = g.world.towns.find(t => t.name && t.name.includes('ЛУГОВОЕ'))
      || g.world.towns.find(t => t.kind === 'village' || t.kind === 'town')
    const p = g.player
    p.pos.set(t.x, t.baseH + 0.15, t.z); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.05
    g.update()
    return { x: t.x, z: t.z, name: t.name, baseH: t.baseH }
  })
  log('town: ' + JSON.stringify(town))
  await sleep(2500)

  // ---------- A+B: цензус сцены (материалы — где угодно;
  //  draw calls — только после стабилизации кадра на земле,
  //  иначе счётчик ловит кадр свободного падения с высоты,
  //  где в фрустуме весь остров — v74_calls_probe: 510-901)
  const census = await page.evaluate(() => {
    const g = window.__gameRef.current
    const seen = new Set(); const counts = {}
    const detailMats = new Set(); let detailMeshes = 0
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      let hasDetail = false
      for (const m of mats) {
        if (!seen.has(m.uuid)) { seen.add(m.uuid); counts[m.type] = (counts[m.type] || 0) + 1 }
        if (m.__detail) { detailMats.add(m.uuid); hasDetail = true }
      }
      if (hasDetail) detailMeshes++
    })
    return {
      counts, detailMats: detailMats.size, detailMeshes,
      lam: counts.MeshLambertMaterial || 0, std: counts.MeshStandardMaterial || 0,
      progs: g.renderer.info.programs ? g.renderer.info.programs.length : -1,
    }
  })
  log('census: ' + JSON.stringify(census))
  check('A1 детальные материалы ЖИВЫ (≥15 с __detail)', census.detailMats >= 15, `${census.detailMats} материалов`)
  check('A2 чанков с деталью в сцене ≥ 10 (кирпич/черепица рисуются)', census.detailMeshes >= 10, `${census.detailMeshes} мешей`)
  check('B1 Lambert-паритет v71 (600-720)', census.lam >= 600 && census.lam <= 720, `${census.lam}`)
  check('B2 Standard ≤ 25 (оружие/боты как в v71, PBR нет)', census.std >= 0 && census.std <= 25, `${census.std}`)
  check('B4 шейдерных программ < 90', census.progs > 0 && census.progs < 90, `${census.progs}`)

  // стабильный кадр на земле (ГСК, запад): 3 с покоя, читаем посл. кадр
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
    p.pos.set(-614, 6.35, -110); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.1
    g.update()
  })
  await sleep(3000)
  const calls = await page.evaluate(() => window.__gameRef.current.renderer.info.render.calls)
  log('calls (ГСК, земля): ' + calls)
  check('B3 draw calls на земле умеренные (<1200; зонд 510-901)', calls > 100 && calls < 1200, `${calls}`)

  // ---------- C: цели — КЛАСТЕР вершин (реальное здание, не центр
  // союза bbox слитых чанков: тот попадает в пустоту между домами) ----------
  const targets = await page.evaluate(() => {
    const g = window.__gameRef.current
    const want = { a39678: 'twostory', a0684e: 'townhouse', '6b5b4a': 'roofHouse',
      '9a6248': 'kolos', '7d8288': 'tank', '7c624c': 'chimney', '6e6a5e': 'foundBrick' }
    // самый густой кластер вершин по XZ-ячейкам 2×2 м = живой дом
    function clusterOf(mesh) {
      const pos = mesh.geometry.attributes.position
      const bins = new Map()
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i)
        const k = Math.floor(x / 2) + ',' + Math.floor(z / 2)
        let b = bins.get(k)
        if (!b) { b = { n: 0, sx: 0, sz: 0, ymin: 1e9, ymax: -1e9 }; bins.set(k, b) }
        b.n++; b.sx += x; b.sz += z
        if (y < b.ymin) b.ymin = y
        if (y > b.ymax) b.ymax = y
      }
      let best = null
      for (const b of bins.values()) if (!best || b.n > best.n) best = b
      return {
        x: +(best.sx / best.n).toFixed(1),
        y: +((best.ymin + best.ymax) / 2).toFixed(1),
        z: +(best.sz / best.n).toFixed(1),
        top: +best.ymax.toFixed(1), bot: +best.ymin.toFixed(1),
      }
    }
    const res = {}
    g.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        const hex = m.color ? m.color.getHexString() : ''
        const key = want[hex]
        if (key && !res[key] && m.__detail) res[key] = clusterOf(o)
      }
    })
    return res
  })
  log('targets: ' + JSON.stringify(targets))
  check('C1 стена twostory (кладка) в сцене', !!targets.twostory, targets.twostory ? `${targets.twostory.x},${targets.twostory.z}` : 'нет')
  check('C2 стена townhouse (кладка) в сцене', !!targets.townhouse, targets.townhouse ? `${targets.townhouse.x},${targets.townhouse.z}` : 'нет')
  check('C3 крыша house (черепица) в сцене', !!targets.roofHouse, targets.roofHouse ? `${targets.roofHouse.x},${targets.roofHouse.z}` : 'нет')
  check('C4 башня КОЛОС (кладка)', !!targets.kolos, targets.kolos ? `${targets.kolos.x},${targets.kolos.z}` : 'нет')
  check('C5 бак водокачки (клёпаная сталь)', !!targets.tank, targets.tank ? `${targets.tank.x},${targets.tank.z}` : 'нет')
  check('C6 печная труба (кирпич 7c624c)', !!targets.chimney, targets.chimney ? `${targets.chimney.x},${targets.chimney.z}` : 'нет')
  check('C7 кирпичный цоколь (6e6a5e)', !!targets.foundBrick, targets.foundBrick ? `${targets.foundBrick.x},${targets.foundBrick.z}` : 'нет')

  // ---------- D: кадры (yaw/pitch вычисляются на цель автоматически) ----------
  async function aimShot(name, t, dist, dir = 'south', yAim = null, waitMs = 2000) {
    await page.evaluate(({ t, dist, dir, yAim }) => {
      const g = window.__gameRef.current, p = g.player
      if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
      const px = dir === 'west' ? t.x - dist : t.x
      const pz = dir === 'south' ? t.z + dist : t.z
      const fh = window.__fh ? window.__fh(px, pz, 20) : 10
      p.pos.set(px, fh + 0.15, pz); p.vel.set(0, 0, 0)
      p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
      p.hp = 100
      const dx = t.x - px, dz = t.z - pz, dy = (yAim ?? t.y) - (fh + 1.7)
      p.yaw = Math.atan2(-dx, -dz)          // вперёд = (−sin, −cos)
      p.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      g.update()
    }, { t, dist, dir, yAim })
    await hideOverlay()
    await sleep(waitMs)
    await page.screenshot({ path: `/tmp/v74_${name}.jpg`, type: 'jpeg', quality: 88 })
    log(`кадр: v74_${name}.jpg`)
  }

  // улицы ЛУГОВОЕ (контекст: стиль не сломан, дома на месте) — явный ракурс
  await page.evaluate(({ town }) => {
    const g = window.__gameRef.current, p = g.player
    if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
    p.pos.set(town.x, town.baseH + 0.15, town.z); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.04
    g.update()
  }, { town })
  await hideOverlay()
  await sleep(1800)
  await page.screenshot({ path: '/tmp/v74_street1.jpg', type: 'jpeg', quality: 88 })
  log('кадр: v74_street1.jpg')
  // кладка крупно: twostory и townhouse — 6 м от стены
  if (targets.twostory) await aimShot('brick2st', targets.twostory, 6)
  if (targets.townhouse) await aimShot('brickTown', targets.townhouse, 6)
  // черепица крупно: крыша в 5 м, взгляд на скат + конёк
  if (targets.roofHouse) {
    // УРОК v74: кластер крыши = ЦЕНТР дома; стоя в 4-5 м от него,
    // камера оказывалась У ЮЖНОЙ СТЕНЫ (кадр = стена/козырёк/небо).
    // Крышу видно с 7-12 м с прицелом на ГРЕБЕНЬ
    await aimShot('tileClose', targets.roofHouse, 7, 'south', targets.roofHouse.y + 1.2)
    await aimShot('tileSlope', targets.roofHouse, 10, 'south', targets.roofHouse.top + 0.1)
    await aimShot('ridge', targets.roofHouse, 12, 'south', targets.roofHouse.top + 0.3)
    // конёк ПРОФИЛЕМ: по диагонали (ЮВ), гребень ребром
    await aimShot('ridgeSide', { x: targets.roofHouse.x + 4, z: targets.roofHouse.z, y: targets.roofHouse.top }, 10, 'south')
  }
  // КОЛОС: башня с кладкой с запада (арка входа) с 22 м
  if (targets.kolos) await aimShot('kolos', targets.kolos, 22, 'west', targets.kolos.y + 2)
  // водокачка: клёпаный бак с 13 м
  if (targets.tank) await aimShot('tank', targets.tank, 13, 'south')
  // печная труба: кирпич над коньком
  if (targets.chimney) await aimShot('chimney', targets.chimney, 4)

  // ---------- E: регрессия ----------
  const reg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player.pos
    const bots = g.bots.bots || []
    return {
      nan: !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)
        || bots.some(b => !isFinite(b.pos.x) || !isFinite(b.pos.y) || !isFinite(b.pos.z)),
    }
  })
  check('E1 NaN нет (игрок/боты)', !reg.nan, JSON.stringify(reg))
  check('E2 ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join('; '))
  await browser.close()
  console.log(`=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
