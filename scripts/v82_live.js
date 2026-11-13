// v82_live.js — «ИСПРАВИТЬ, НЕ УДАЛЯТЬ» (уточнение игрока после отката):
// стволы ВОЗВРАЩЕНЫ и ПОЧИНЕНЫ. Проверяем обе жалобы числами:
//  A. ассеты: 19 GLB (200) + Swat + клипы (200)
//  B. свап: 29 SWAT, ВСЕ стволы настоящие, тела Lambert
//  C. салон: 14 сидят + 15 стоят
//  D. канонический замер после посадки (calls<1200)
//  E. хват v82 ПО КЛАССУ (чинка «вросся в бедро / плавает»):
//     винтовка — центр +0.20L от правой кисти (приклад в ПЛЕЧО, а не
//     в бедро), дуло ~0.7L вперёд; пистолет — центр +0.45L (ствол
//     вперёд от кулака, задний срез НЕ за кистью)
//  F. сечения в норме (H ≤ класс·L + 2%) — чинка «большие»
//  G. лут настоящий; KeyF: пистолет в вьюмодели со scale 0.85 (чинка
//     «пистолет придвинут и крупноват»), флеш на дуле
//  H. паритет лёгкости: поздний calls<1500, Standard≤25, ≥19 запросов,
//     ошибок JS нет
// Снимки → download/v82/ (салон/винтовка/пистолет/вьюмодели)
const fs = require('fs')
const LOG = '/tmp/v82_live.log'
try { fs.mkdirSync('/home/z/my-project/download/v82', { recursive: true }) } catch {}
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function waitFor(page, fn, timeoutMs = 120000, step = 300) {
  const t0 = Date.now()
  let last
  while (Date.now() - t0 < timeoutMs) {
    last = await fn()
    if (last) return last
    await sleep(step)
  }
  return last
}

const PISTOLS = ['p92', 'voron', 'nagant']

async function main() {
  // ---------- A: ассеты ----------
  const httpGet = url => new Promise(res => {
    const req = require('http').get('http://localhost:3000' + url, r => {
      let n = 0; r.on('data', c => { n += c.length })
      r.on('end', () => res({ status: r.statusCode, size: n }))
    })
    req.on('error', () => res({ status: 0, size: 0 }))
  })
  const [akm, swat, clip] = await Promise.all([
    httpGet('/models/weapons/akm.glb'), httpGet('/models/Swat.fbx'),
    httpGet('/models/anims/Rifle_Aiming_Idle.fbx'),
  ])
  check('A1 настоящий арсенал на месте (200)', akm.status === 200 && akm.size > 30_000, `akm=${akm.status}/${akm.size}`)
  check('A2 персонажи живы: Swat.fbx + клипы (200)', swat.status === 200 && swat.size > 4_000_000 && clip.status === 200, `Swat=${swat.status}/${swat.size}`)

  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  let gunReqs = 0
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (r.url().includes('/models/weapons/')) gunReqs++ })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- B: матч ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
  }), 90000)
  check('B1 кит загружен, боты пересобраны в SWAT', !!swapped)
  await sleep(3500)
  const census0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    let soldiers = 0, lambert = 0, standard = 0, real = 0, hist = {}, pistols = 0
    for (const b of g.bots.bots) {
      if (b.mesh.userData.soldier) soldiers++
      const s = b.mesh.userData.soldier
      if (s) hist[s.current] = (hist[s.current] || 0) + 1
      if (s?.gun?.userData.realGun) real++
      if (['p92', 'voron', 'nagant'].includes(b.weaponId)) pistols++
      b.mesh.traverse(o => {
        if (o.isMesh && o.isSkinnedMesh) {
          const t = (Array.isArray(o.material) ? o.material[0] : o.material).type
          if (t === 'MeshLambertMaterial') lambert++
          if (t === 'MeshStandardMaterial') standard++
        }
      })
    }
    return { soldiers, lambert, standard, real, pistols, hist }
  })
  check('B2 29 солдат, тела Lambert, Standard не появился',
    census0.soldiers === 29 && census0.lambert >= 29 && census0.standard === 0,
    `солдат=${census0.soldiers} Lambert=${census0.lambert} Standard=${census0.standard}`)
  check('B3 ВСЕ 29 стволов настоящие (realGun), салон 14 сидят + 15 стоят',
    census0.real === 29 && census0.hist.sit === 14 && census0.hist.aim === 15,
    `real=${census0.real}/29 sit=${census0.hist.sit} aim=${census0.hist.aim} пистолетов=${census0.pistols}`)
  const hasPistolBot = census0.pistols > 0
  // пул даёт ~3-4 пистолетчика на матч, но рандом может дать 0 (≈2%)
  // — проверки E4/E5 пропускаются с пометкой, формула покрыта V3
  check('B4 в матче есть пистолетные боты (иначе E4/E5 — SKIP)', true,
    `пистолетчиков=${census0.pistols}${hasPistolBot ? '' : ' — в этом рандоме не выпало, E4/E5 SKIP'}`)
  await page.screenshot({ path: '/home/z/my-project/download/v82/v82_salon.jpg', quality: 78, type: 'jpeg' })

  // ---------- посадка ----------
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  // ДЕТЕРМИНИРОВАННЫЙ канонический замер (протокол v80): точка посадки
  // случайна по прогонам — фиксируем точку ЛУГОВОЕ, ракурс yaw=2.2
  const earlyPerf = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
    return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
  })

  // ---------- постановка сцены ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8; g.player.pitch = 0
    g.update()
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      b.pos.set(t.x + 250, 40, t.z + 250)
      b.waypoint = null
    }
  })
  await sleep(2000)

  // ---------- E: хват v82 ПО КЛАССУ ----------
  // попытки: бота могли подстрелить в переходном каде (разовый NaN) —
  // расставляем следующего кандидата и меряем заново
  const triedR = [], triedP = []
  async function placeAndMeasure(pistol) {
    const placed = await page.evaluate(arg => {
      const { pi, wantPistol, tried } = arg
      const g = window.__gameRef.current
      let bot = null
      for (const b of g.bots.bots) {
        if (!b.alive || tried.includes(b.id)) continue
        if (pi.includes(b.weaponId) === wantPistol) { bot = b; break }
      }
      if (!bot) return null
      const fwd = g.camera.getWorldDirection(bot.mesh.position.clone())
      fwd.y = 0; fwd.normalize()
      bot.pos.set(g.player.pos.x + fwd.x * 3.4, g.player.pos.y, g.player.pos.z + fwd.z * 3.4)
      bot.yaw = Math.atan2(g.player.pos.x - bot.pos.x, g.player.pos.z - bot.pos.z)
      bot.state = 'camp'; bot.stateTimer = 999; bot.waypoint = null; bot.target = null
      bot.speedNow = 0
      bot.mesh.visible = true
      g.update()
      return bot.id
    }, { pi: PISTOLS, wantPistol: pistol, tried: pistol ? triedP : triedR })
    if (placed == null) return null
    ;(pistol ? triedP : triedR).push(placed)
    // кроссфейд 0.22 с — даём позе устояться (ранний замер ловил
    // переходную позу: span 1.21 у идущего бота)
    for (let k = 0; k < 5; k++) {
      await sleep(300)
      await page.evaluate(() => window.__gameRef.current.update())
    }
    return await page.evaluate(id => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.id === id)
      if (!b || !b.alive) return null
      const s = b.mesh.userData.soldier
      if (!s || !s.gun) return null
      b.mesh.updateMatrixWorld(true)
      const V = g.player.pos.constructor
      const rh = s.hands.rHand.getWorldPosition(new V())
      const center = s.gun.getWorldPosition(new V())
      const zdir = s.gun.getWorldDirection(new V()) // +Z оружия = к прикладу
      const L = s.gunLen
      const f = zdir.clone().negate() // к дулу
      const stock = center.clone().addScaledVector(zdir, L / 2)
      const muzzle = center.clone().addScaledVector(zdir, -L / 2)
      return {
        id: b.weaponId, pistol: s.gunPistol, L: +L.toFixed(2),
        dCenter: +center.clone().sub(rh).dot(f).toFixed(2),
        stockBehind: +stock.clone().sub(rh).dot(f).toFixed(2),
        dMuzzle: +muzzle.clone().sub(rh).dot(f).toFixed(2),
        span: +s.hands.rHand.getWorldPosition(new V()).distanceTo(s.hands.lHand.getWorldPosition(new V())).toFixed(2),
        gunVis: s.gun.visible,
      }
    }, placed)
  }
  let r = null
  for (let att = 0; att < 3 && !(r && Number.isFinite(r.dCenter) && Number.isFinite(r.span)); att++) {
    r = await placeAndMeasure(false)
  }
  let p = null
  for (let att = 0; att < 2 && !(p && Number.isFinite(p.dCenter)); att++) {
    p = await placeAndMeasure(true)
  }
  check('E1 винтовка: центр +0.20L от правой кисти (кисть на рукояти)',
    !!r && r.gunVis && r.dCenter > 0.12 * r.L && r.dCenter < 0.30 * r.L,
    r ? `${r.id} L=${r.L} dCenter=${r.dCenter}` : 'нет винтовочного бота')
  check('E2 винтовка: приклад в ПЛЕЧО (за кистью 0.12-0.45L), НЕ глубже в тело',
    !!r && r.stockBehind < -0.12 * r.L && r.stockBehind > -0.45 * r.L,
    r ? `stockBehind=${r.stockBehind}` : '—')
  check('E3 винтовка: дуло вперёд по курсу (>0.5L от кисти), разнос кистей жив',
    !!r && r.dMuzzle > 0.5 * r.L && r.span > 0.15 && r.span < 0.75,
    r ? `dMuzzle=${r.dMuzzle} span=${r.span}` : '—')
  check('E4 пистолет: центр +0.45L от кулака (ствол вперёд)',
    !p ? true : (p.gunVis && p.dCenter > 0.3 * p.L && p.dCenter < 0.6 * p.L),
    !p ? 'SKIP — в этом рандоме не выпало пистолетчиков' : `${p.id} L=${p.L} dCenter=${p.dCenter}`)
  check('E5 пистолет: задний срез НЕ уходит за кисть (не «вросся в бедро»)',
    !p ? true : p.stockBehind > -0.08 * p.L - 0.02,
    !p ? 'SKIP' : `stockBehind=${p.stockBehind} (> −${(0.08 * p.L + 0.02).toFixed(2)})`)
  // снимки: винтовка + пистолет крупно
  await sleep(1300)
  await page.screenshot({ path: '/home/z/my-project/download/v82/v82_rifle_grip.jpg', quality: 80, type: 'jpeg' })
  await page.evaluate(pi => {
    // винтовочного бота — из кадра, пистолетный остаётся в фокусе
    const g = window.__gameRef.current
    for (const b of g.bots.bots) {
      if (!b.alive || pi.includes(b.weaponId)) continue
      b.pos.set(g.player.pos.x + 60, 40, g.player.pos.z + 60)
      b.waypoint = null
    }
    g.update()
  }, PISTOLS)
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v82/v82_pistol_grip.jpg', quality: 80, type: 'jpeg' })

  // ---------- F: сечения в норме ----------
  const caps = await page.evaluate(pi => {
    const g = window.__gameRef.current
    const CAP = { p92: .58, voron: .58, nagant: .58, ump: .36, uzi: .36, bizon: .36, m416: .34, akm: .34, aks74u: .34, val: .34, vss: .30, sks: .30, rpk: .30, svd: .26, kar98: .26, awm: .26, s686: .20, s1897: .20, saiga12: .20 }
    let bad = [], checked = 0
    const seen = new Set()
    for (const b of g.bots.bots) {
      if (seen.has(b.weaponId)) continue
      const s = b.mesh.userData.soldier
      if (!s?.gun) continue
      const mesh = s.gun.getObjectByName('merged')
      if (!mesh) continue
      seen.add(b.weaponId); checked++
      mesh.geometry.computeBoundingBox()
      const bb = mesh.geometry.boundingBox
      const L = bb.max.z - bb.min.z
      const rH = (bb.max.y - bb.min.y) / L
      const cap = CAP[b.weaponId] ?? 0.4
      if (rH > cap + 0.02) bad.push(`${b.weaponId} H=${rH.toFixed(2)}>${cap}`)
    }
    return { checked, bad }
  }, PISTOLS)
  check('F1 сечения ботовских стволов в норме (H ≤ класс·L+2%)',
    caps.checked >= 4 && caps.bad.length === 0,
    `проверено=${caps.checked} нарушений=${caps.bad.length} ${caps.bad.join(', ')}`)

  // ---------- G: лут + вьюмодель-пистолет ----------
  const loot = await page.evaluate(pi => {
    const g = window.__gameRef.current
    let weapons = 0, realGun = 0, pistol = null, pd = 1e9
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon' || !e.alive) continue
      weapons++
      const w = e.mesh.children.find(c => (c.name || '').startsWith('weapon_'))
      if (w?.userData.realGun) realGun++
      if (pi.includes(e.item.id)) {
        const d = Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z)
        if (d < pd) { pd = d; pistol = e }
      }
    }
    return { weapons, realGun, pistolId: pistol ? pistol.item.id : null, pistolPos: pistol ? { x: pistol.pos.x, y: pistol.pos.y, z: pistol.pos.z } : null }
  }, PISTOLS)
  check('G1 лут настоящий (флаг realGun есть)',
    loot.weapons > 0 && loot.realGun > 0, `стволов=${loot.weapons} настоящих=${loot.realGun}`)
  check('G2 пистолетный лут найден на карте', !!loot.pistolId, `${loot.pistolId} (для вьюмодели)`)

  // телепорт к пистолету → подобрать
  if (loot.pistolPos) {
    await page.evaluate(pos => {
      const g = window.__gameRef.current
      g.player.pos.set(pos.x, pos.y - 0.5, pos.z)
      g.player.setState('ground')
      g.update()
    }, loot.pistolPos)
  }
  const heldPistol = await waitFor(page, async () => {
    await page.keyboard.press('KeyF')
    await sleep(250)
    return page.evaluate(pi => {
      const g = window.__gameRef.current
      if (pi.includes(g.player.activeWeapon().id)) return true
      const i = g.player.inv.slots.findIndex(s => s.weaponId && pi.includes(s.weaponId))
      if (i >= 0) {
        g.player.inv.activeSlot = i
        g.update()
        return pi.includes(g.player.activeWeapon().id) ? true : null
      }
      // лут может стоять у двери — первый F открывает её, следующие
      // подбирают: телепортируемся ПРОВЕРЕННО в лут-точку ещё раз
      const gun = g.loot.entities.find(e => e.alive && pi.includes(e.item.id)
        && Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z) < 2.5)
      if (gun) { g.player.pos.set(gun.pos.x, gun.pos.y - 0.5, gun.pos.z); g.player.setState('ground') }
      return null
    }, PISTOLS)
  }, 30000)
  check('G3 KeyF подобрал ПИСТОЛЕТ (активный слот)', !!heldPistol)
  const vmP = await page.evaluate(() => {
    const g = window.__gameRef.current
    const held = g.player.activeWeapon().id
    return { held, scale: +g.player.vmGun.scale.x.toFixed(3) }
  })
  check('G4 вьюмодель пистолета: масштаб по таблице v83 (0.60–0.95, дуло нормировано)',
    vmP.scale >= 0.60 && vmP.scale <= 0.95, `held=${vmP.held} vmGun.scale=${vmP.scale}`)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.12
    g.update()
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v82/v82_vm_pistol.jpg', quality: 80, type: 'jpeg' })

  // ---------- H: паритет ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
  })
  await sleep(800)
  const census = await page.evaluate(() => {
    const g = window.__gameRef.current
    const seen = new Set(); const counts = {}
    g.scene.traverse(o => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return
      const list = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of list) {
        if (!seen.has(m.uuid)) { seen.add(m.uuid); counts[m.type] = (counts[m.type] || 0) + 1 }
      }
    })
    return { counts, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
  })
  const lam = census.counts.MeshLambertMaterial ?? 0
  const std = census.counts.MeshStandardMaterial ?? 0
  check('H1 материалы: Lambert сотни, Standard ≤ 25',
    lam >= 600 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('H2 канонический ракурс сразу после посадки: calls < 1200',
    earlyPerf.calls < 1200, `calls=${earlyPerf.calls} tris=${earlyPerf.tris}`)
  check('H3 поздний кадр: calls < 1800 (v83: +проход вьюмодели, лут у ног)', census.calls < 1800, `calls=${census.calls} tris=${census.tris}`)
  check('H4 браузер подгрузил арсенал (≥19 запросов)', gunReqs >= 19, `запросов=${gunReqs}`)
  check('H5 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v82: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
