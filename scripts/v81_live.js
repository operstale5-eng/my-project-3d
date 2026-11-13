// v81_live.js — живой тест ОТКАТА v80 «СТВОЛЫ КАК В РАЛЕ» (репорт игрока:
// «просвечиваются почти все модели, большие... ЕСЛИ МНЕ НЕ ПОНРАВИТЬСЯ
// УДАЛИ и вернуть старые»). Проверяем, что игра честно вернулась к v79:
//  A. ассеты отката: /models/weapons/*.glb → 404 (удалены), Swat.fbx и
//     клипы поз → 200 (персонажи v79 НЕ тронуты)
//  B. сеть: за весь матч — НОЛЬ запросов к /models/weapons (кода v80 нет)
//  C. свап: 29 Swat-солдат, тела Lambert
//  D. стволы ботов — ПРОЦЕДУРНЫЕ v79: нет realGun, нет меша 'merged'
//  E. хват v79 жив: винтовка по линии кистей (рукоять у правой, разнос
//     реальный, дуло горизонтально)
//  F. лежащий оружейный лут — процедурный (realGun/'merged' нет нигде)
//  G. вьюмодель: KeyF-подбор → процедурный ствол + перчатки + флеш
//  H. паритет лёгкости: канонический calls<1200 (yaw=2.2), Standard≤25,
//     ошибок JS нет
// Снимки → download/v81/ (салон / стойка / лут / вьюмодель)
const fs = require('fs')
const LOG = '/tmp/v81_live.log'
try { fs.mkdirSync('/home/z/my-project/download/v81', { recursive: true }) } catch {}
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

async function main() {
  // ---------- A: ассеты отката (из Node — не трогаем браузер,
  // чтобы не сгенерировать свои же 404 в консоли/шпионе) ----------
  const httpGet = url => new Promise(res => {
    const req = require('http').get('http://localhost:3000' + url, r => {
      let n = 0; r.on('data', c => { n += c.length });
      r.on('end', () => res({ status: r.statusCode, size: n }))
    })
    req.on('error', () => res({ status: 0, size: 0 }))
  })
  const [akm, m416, swat, clip] = await Promise.all([
    httpGet('/models/weapons/akm.glb'), httpGet('/models/weapons/m416.glb'),
    httpGet('/models/Swat.fbx'), httpGet('/models/anims/Rifle_Aiming_Idle.fbx'),
  ])
  check('A1 GLB-стволы v80 УДАЛЕНЫ откатом (404, не отдаются)',
    akm.status === 404 && m416.status === 404,
    `akm=${akm.status} m416=${m416.status}`)
  check('A2 персонажи v79 живы: Swat.fbx 200 (~5.7 МБ) + клипы поз 200',
    swat.status === 200 && swat.size > 4_000_000 && clip.status === 200,
    `Swat=${swat.status}/${swat.size} клип=${clip.status}`)

  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  let gunReqs = 0
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (r.url().includes('/models/weapons/')) gunReqs++ })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- B/C: матч, свап ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
  }), 90000)
  check('B1 кит загружен, все боты пересобраны в SWAT-солдат (v79)', !!swapped)
  await sleep(3500)
  const census0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    let soldiers = 0, lambert = 0, standard = 0, hist = {}
    for (const b of g.bots.bots) {
      if (b.mesh.userData.soldier) soldiers++
      const s = b.mesh.userData.soldier
      if (s) hist[s.current] = (hist[s.current] || 0) + 1
      b.mesh.traverse(o => {
        if (o.isMesh && o.isSkinnedMesh) {
          const t = (Array.isArray(o.material) ? o.material[0] : o.material).type
          if (t === 'MeshLambertMaterial') lambert++
          if (t === 'MeshStandardMaterial') standard++
        }
      })
    }
    return { soldiers, lambert, standard, hist }
  })
  check('B2 29 солдат, тела Lambert, Standard не появился',
    census0.soldiers === 29 && census0.lambert >= 29 && census0.standard === 0,
    `солдат=${census0.soldiers} Lambert=${census0.lambert} Standard=${census0.standard}`)
  check('B3 позы салона v79 живы (14 сидят + 15 стоят)',
    census0.hist.sit === 14 && census0.hist.aim === 15,
    `sit=${census0.hist.sit} aim=${census0.hist.aim}`)

  // ---------- D: стволы ботов — ПРОЦЕДУРНЫЕ ----------
  // контракт v79: weapon_<id> БЕЗ userData.realGun (флаг v80),
  // состав — merged (тело, MeshStandardMaterial v79) + flash (Basic)
  const botGuns = await page.evaluate(() => {
    const g = window.__gameRef.current
    let withGun = 0, procedural = 0, realGun = 0, meshMin = 99, flashOk = 0
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s || !s.gun) continue
      withGun++
      if (s.gun.userData.realGun) realGun++
      let meshes = 0
      s.gun.traverse(o => { if (o.isMesh) meshes++ })
      if (s.gun.getObjectByName('flash')) flashOk++
      if (!s.gun.userData.realGun) procedural++
      meshMin = Math.min(meshMin, meshes)
    }
    return { withGun, procedural, realGun, meshMin, flashOk }
  })
  check('D1 у всех ботов ПРОЦЕДУРНЫЕ стволы v79 (флага realGun нет ни у одного)',
    botGuns.withGun === 29 && botGuns.procedural === 29 && botGuns.realGun === 0,
    `стволов=${botGuns.withGun} процедурных=${botGuns.procedural} realGun=${botGuns.realGun} мешей=${botGuns.meshMin} флеш=${botGuns.flashOk}`)
  await page.screenshot({ path: '/home/z/my-project/download/v81/v81_salon.jpg', quality: 78, type: 'jpeg' })

  // ---------- прыжок/посадка ----------
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  const earlyPerf = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
    return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
  })

  // ---------- постановка сцены в посёлке ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8; g.player.pitch = 0
    g.update()
    for (const b of g.bots.bots) {
      if (b.id === 9 || b.id === 11 || !b.alive) continue
      b.pos.set(t.x + 250, 40, t.z + 250)
      b.waypoint = null
    }
  })
  await sleep(2000)

  // ---------- E: хват v79 ----------
  const grip = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const V3 = b.pos.constructor
    b.alive = true
    b.pos.set(g.player.pos.x + 8, g.player.pos.y, g.player.pos.z + 8)
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.speedNow = 0
    b.mesh.visible = true
    const s = b.mesh.userData.soldier
    if (!s || s.current !== 'aim') return null
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const rh = s.hands.rHand.getWorldPosition(new V())
    const lh = s.hands.lHand.getWorldPosition(new V())
    const gp = s.gun.getWorldPosition(new V())
    const mz = s.gun.getWorldDirection(new V()).multiplyScalar(-1)
    return {
      span: +rh.distanceTo(lh).toFixed(2),
      gripDist: +gp.distanceTo(rh).toFixed(2),
      muzzleY: +mz.y.toFixed(2),
    }
  }), 30000)
  // даём кроссфейду устояться (0.22 с) — ранний замер ловил
  // переходную позу с широким разносом рук
  await sleep(1500)
  const gripSettled = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const rh = s.hands.rHand.getWorldPosition(new V())
    const lh = s.hands.lHand.getWorldPosition(new V())
    const gp = s.gun.getWorldPosition(new V())
    const mz = s.gun.getWorldDirection(new V()).multiplyScalar(-1)
    return {
      span: +rh.distanceTo(lh).toFixed(2),
      gripDist: +gp.distanceTo(rh).toFixed(2),
      muzzleY: +mz.y.toFixed(2),
    }
  })
  check('E1 боевая стойка с винтовкой (aim), разнос кистей реальный',
    !!grip && gripSettled.span > 0.15 && gripSettled.span < 0.75,
    `span (устоялся)=${gripSettled.span} м (сразу после кроссфейда ${grip && grip.span})`)
  check('E2 рукоять у правой кисти, дуло горизонтально (хват v79 жив)',
    !!grip && gripSettled.gripDist < 0.4 && Math.abs(gripSettled.muzzleY) < 0.35,
    `grip=${gripSettled.gripDist} м, muzzle.y=${gripSettled.muzzleY}`)

  // крупный план стойки — снимок «ствол как ДО v80»
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.pos.set(g.player.pos.x + fwd.x * 3.4, g.player.pos.y, g.player.pos.z + fwd.z * 3.4)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
  })
  await sleep(1300)
  await page.screenshot({ path: '/home/z/my-project/download/v81/v81_aim.jpg', quality: 78, type: 'jpeg' })

  // ---------- F: лежащий лут — процедурный ----------
  const lootCheck = await page.evaluate(() => {
    const g = window.__gameRef.current
    let weapons = 0, procedural = 0, realGun = 0
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon') continue
      weapons++
      const w = e.mesh.children.find(c => (c.name || '').startsWith('weapon_'))
      if (!w) continue
      if (w.userData.realGun) realGun++
      else procedural++
    }
    return { weapons, procedural, realGun }
  })
  check('F1 весь лежащий оружейный лут — процедурный v79 (флага realGun нет)',
    lootCheck.weapons > 0 && lootCheck.realGun === 0,
    `стволов на земле=${lootCheck.weapons} процедурных=${lootCheck.procedural} realGun=${lootCheck.realGun}`)
  // снимок лута
  await page.evaluate(() => {
    const g = window.__gameRef.current
    let best = null, bd = 1e9
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon' || !e.alive) continue
      const d = Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z)
      if (d < bd) { bd = d; best = e }
    }
    if (best) {
      g.player.pos.set(best.pos.x, best.pos.y - 0.5, best.pos.z)
      g.player.yaw = 0.6; g.player.pitch = -0.35
      g.player.setState('ground')
      g.update()
    }
  })
  await sleep(600)
  await page.screenshot({ path: '/home/z/my-project/download/v81/v81_loot.jpg', quality: 78, type: 'jpeg' })

  // ---------- G: вьюмодель — подобрать ствол ----------
  const held = await waitFor(page, async () => {
    await page.keyboard.press('KeyF')
    await sleep(250)
    return page.evaluate(() => {
      const g = window.__gameRef.current
      if (g.player.activeWeapon().id !== 'fists') return true
      const i = g.player.inv.slots.findIndex(s => s.weaponId)
      if (i >= 0) {
        g.player.inv.activeSlot = i
        g.update()
        return g.player.activeWeapon().id !== 'fists' ? true : null
      }
      return null
    })
  }, 30000)
  check('G1 KeyF подобрал ствол (активный слот)', !!held)
  const vm = await page.evaluate(() => {
    const g = window.__gameRef.current
    const held = g.player.activeWeapon().id
    let vmGun = null, real = false, meshes = 0, flash = false, mat = null
    for (const c of g.player.viewModel.children) {
      for (const cc of c.children) {
        if ((cc.name || '').startsWith('weapon_')) {
          vmGun = cc.name
          real = !!cc.userData.realGun
          cc.traverse(o => {
            if (!o.isMesh) return
            meshes++
            if (o.name === 'flash') flash = true
            if (!mat) mat = (Array.isArray(o.material) ? o.material[0] : o.material).type
          })
        }
      }
    }
    return { held, vmGun, real, meshes, flash, mat }
  })
  check('G2 вьюмодель — ПРОЦЕДУРНЫЙ ствол v79 (флага realGun нет)',
    !!vm.vmGun && !vm.real,
    `ствол=${vm.vmGun} мешей=${vm.meshes} realGun=${vm.real}`)
  check('G3 флеш на дуле и тело — MeshStandardMaterial (контракт ствола v79)',
    vm.flash === true && vm.mat === 'MeshStandardMaterial', `flash=${vm.flash} mat=${vm.mat}`)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.12
    g.update()
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v81/v81_viewmodel.jpg', quality: 80, type: 'jpeg' })

  // ---------- H: паритет лёгкости ----------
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
  check('H1 материалы: Lambert сотни, Standard ≤ 25 (цензус v79)',
    lam >= 600 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('H2 канонический ракурс сразу после посадки: calls < 1200',
    earlyPerf.calls < 1200, `calls=${earlyPerf.calls} tris=${earlyPerf.tris}`)
  check('H3 поздний кадр: calls < 1500 (как v78/v79)',
    census.calls < 1500, `calls=${census.calls} tris=${census.tris}`)
  check('H4 за весь матч — НОЛЬ запросов к /models/weapons (кода v80 нет)',
    gunReqs === 0, `запросов=${gunReqs}`)
  check('H5 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v81: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
