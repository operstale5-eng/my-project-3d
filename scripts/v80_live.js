// v80_live.js — живой тест v80 «СТВОЛЫ КАК В РЕАЛЕ»: настоящее
// оружие (Quaternius CC0) вместо процедурных боксов.
//  A. ассеты: 19 GLB отдаются (200)
//  B. свап: боты-солдаты получают НАСТОЯЩИЕ винтовки (не кубики),
//     1 меш/1 Lambert(vertexColors) на ствол, клоны делят геометрию
//  C. салон: 14 сидят + 15 стоят, у стоящих винтовки ВИДНЫ и настоящие
//  D. посадка: канонический замер calls<1200 (yaw=2.2 сразу после
//     посадки); лут на земле пересобран в настоящие стволы
//  E. вьюмодель: игрок ПОДОБРАЛ настоящий ствол (телепорт + KeyF),
//     в руках настоящая винтовка, флеш на дуле
//  F. боты на земле: хват по линии кистей (рукоять у правой кисти,
//     дуло вперёд), стрельба, смерть с винтовкой
//  G. паритет лёгкости: Standard не растёт, ошибок JS нет
const fs = require('fs')
const LOG = '/tmp/v80_live.log'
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

const GUN_IDS = ['m416', 'akm', 'aks74u', 'val', 'vss', 'rpk', 'sks', 'svd',
  'kar98', 'awm', 'ump', 'bizon', 'uzi', 'p92', 'voron', 'nagant',
  's686', 's1897', 'saiga12']

async function main() {
  fs.mkdirSync('/home/z/my-project/download/v80', { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- A: ассеты ----------
  const assets = await page.evaluate(async ids => {
    const out = {}
    for (const id of ids) {
      const r = await fetch(`/models/weapons/${id}.glb`)
      out[id] = { status: r.status, size: (await r.arrayBuffer()).byteLength }
    }
    return out
  }, GUN_IDS)
  const okA = GUN_IDS.every(id => assets[id].status === 200 && assets[id].size > 20000)
  check('A1 все 19 GLB-стволов отдаются (200, >20 КБ)', okA,
    `сумма ${(GUN_IDS.reduce((s, i) => s + assets[i].size, 0) / 1e6).toFixed(2)} МБ`)

  // ---------- B: свап + настоящие стволы ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  // солдаты + НАСТОЯЩИЕ винтовки (свап ждёт Promise.all [кит, стволы])
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g || !g.bots.bots[0]) return null
    const s = g.bots.bots[0].mesh.userData.soldier
    if (!s) return null
    return s.gun && s.gun.userData.realGun ? true : null
  }), 90000)
  check('B1 свап: солдаты ждут настоящий арсенал (gun.userData.realGun)', !!swapped)
  const census0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    let soldiers = 0, realGuns = 0, lambertGuns = 0, gunMeshes = 0
    const geoSet = new Set()
    for (const b of g.bots.bots) {
      if (b.mesh.userData.soldier) soldiers++
      const s = b.mesh.userData.soldier
      if (s?.gun?.userData.realGun) realGuns++
      const gm = s?.gun?.getObjectByName('merged')
      if (gm) {
        gunMeshes++
        geoSet.add(gm.geometry.uuid)
        const m = Array.isArray(gm.material) ? gm.material[0] : gm.material
        if (m.type === 'MeshLambertMaterial' && m.vertexColors) lambertGuns++
      }
    }
    return { soldiers, realGuns, lambertGuns, gunMeshes, geoGeoms: geoSet.size }
  })
  check('B2 29 солдат, у ВСЕХ настоящие стволы',
    census0.soldiers === 29 && census0.realGuns === 29,
    `солдат=${census0.soldiers} настоящих=${census0.realGuns}`)
  check('B3 каждый ствол — 1 меш Lambert(vertexColors), геометрия ДЕЛИТСЯ',
    census0.lambertGuns === 29 && census0.gunMeshes === 29 && census0.geoGeoms <= 19,
    `мешей=${census0.gunMeshes} геометрий=${census0.geoGeoms} (по классам стволов)`)

  // ---------- C: салон ----------
  await sleep(3000)
  const cabin = await page.evaluate(() => {
    const g = window.__gameRef.current
    const hist = {}
    let gunVis = 0
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s) continue
      hist[s.current] = (hist[s.current] || 0) + 1
      if (s.gun?.visible) gunVis++
    }
    return { hist, gunVis }
  })
  check('C1 в салоне: 14 сидят + 15 стоят (поз v79 не сломаны)',
    cabin.hist.sit === 14 && cabin.hist.aim === 15,
    `sit=${cabin.hist.sit} aim=${cabin.hist.aim}`)
  check('C2 у стоящих в проходе винтовки ВИДНЫ (десант с оружием)',
    cabin.gunVis >= 15, `видимых винтовок=${cabin.gunVis}/29`)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_salon.jpg', quality: 78, type: 'jpeg' })

  // ---------- D: посадка + лут ----------
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  // канонический замер производительности — МЕТОДИКА v76/v77:
  // yaw=2.2, pitch=0.05, открытая местность. Точка посадки сама
  // случайна (по прогонам 14..1340: вода/небо vs город+лес) — как и
  // в v77 ракурс приводится к каноническому, теперь и ТОЧКА тоже
  // (ЛУГОВОЕ, открытое поле): замер детерминирован и сопоставим
  // между версиями. Медиана из 3 кадров
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
  })
  await sleep(1600)
  const samples = []
  for (let i = 0; i < 3; i++) {
    samples.push(await page.evaluate(() => {
      const g = window.__gameRef.current
      return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
    }))
    await sleep(700)
  }
  const med = [...samples].sort((a, b) => a.calls - b.calls)[1]
  const earlyPerf = med
  check('D1 канонический ракурс (ЛУГОВОЕ, yaw=2.2): медиана calls < 1200',
    earlyPerf.calls < 1200, `calls=${earlyPerf.calls} (из ${samples.map(s => s.calls).join('/')}) tris=${earlyPerf.tris}`)

  // лут на земле пересобран в настоящие стволы (подписка refreshWeaponLoot).
  // Оружие БЕЗ GLB (арбалет/РПГ/мачете/бинокль/ракетница) остаётся
  // процедурным ПО ДИЗАЙНУ — его не считаем
  const lootReal = await waitFor(page, () => page.evaluate(ids => {
    const g = window.__gameRef.current
    let weapons = 0, real = 0, expected = 0
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon') continue
      weapons++
      const w = e.mesh.children.find(c => (c.name || '').startsWith('weapon_'))
      if (ids.includes(e.item.id)) {
        expected++
        if (w?.userData.realGun) real++
      }
    }
    return expected > 0 && real === expected
      ? { weapons, real, expected } : null
  }, GUN_IDS), 60000)
  check('D2 лежащий лут-оружие пересобран в настоящие стволы (процедурные — только без GLB)',
    !!lootReal, `настоящих=${lootReal ? lootReal.real : 0}/${lootReal ? lootReal.expected : '?'} из всего оружейного лута ${lootReal ? lootReal.weapons : '?'}`)

  // ---------- E: вьюмодель — подобрать настоящий ствол ----------
  const picked = await page.evaluate(ids => {
    const g = window.__gameRef.current
    // ближайший оружейный лут С GLB (чтобы проверить настоящий)
    let best = null, bd = 1e9
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon' || !e.alive) continue
      if (!ids.includes(e.item.id)) continue
      const d = Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z)
      if (d < bd) { bd = d; best = e }
    }
    if (!best) return null
    // вертикаль: подбор требует |лут.y − игрок.y+1| < 1.2 (v48)
    g.player.pos.set(best.pos.x, best.pos.y - 0.5, best.pos.z)
    g.player.setState('ground')
    g.update()
    return { id: best.item.id, dist: +bd.toFixed(1) }
  }, GUN_IDS)
  check('E1 игрок телепортирован к оружейному луту (с GLB, на его высоте)',
    !!picked, `${picked ? picked.id : 'нет'} на ${picked ? picked.dist : '?'} м`)
  const held = await waitFor(page, async () => {
    await page.keyboard.press('KeyF')
    await sleep(250)
    return page.evaluate(() => {
      const g = window.__gameRef.current
      if (g.player.activeWeapon().id !== 'fists') return true
      // слот мог заполниться без автосмены активного — переключаем
      const i = g.player.inv.slots.findIndex(s => s.weaponId)
      if (i >= 0) {
        g.player.inv.activeSlot = i
        g.update()
        return g.player.activeWeapon().id !== 'fists' ? true : null
      }
      return null
    })
  }, 30000)
  check('E2a KeyF подобрал ствол в инвентарь (слот активен)', !!held)
  const vm = await page.evaluate(() => {
    const g = window.__gameRef.current
    const held = g.player.activeWeapon().id
    let vmGun = null, real = false, mat = null, flash = null, vmHands = null
    // viewmodel → vmGun (первый ребёнок viewModel)
    for (const c of g.player.viewModel.children) {
      for (const cc of c.children) {
        if ((cc.name || '').startsWith('weapon_')) {
          vmGun = cc.name
          real = !!cc.userData.realGun
          const m = cc.getObjectByName('merged')
          mat = m ? (Array.isArray(m.material) ? m.material[0] : m.material).type : null
          flash = !!cc.getObjectByName('flash')
          vmHands = cc.getObjectByName('vmHands')?.children.length ?? 0
        }
      }
    }
    return { held, vmGun, real, mat, flash, vmHands }
  })
  check('E2 подобрал настоящий ствол (в руках не процедурный)',
    vm.held !== 'fists' && vm.real === true,
    `в руках: ${vm.held}, модель ${vm.vmGun}, realGun=${vm.real}`)
  check('E3 материал вьюмодели — Lambert(vertexColors), флеш на дуле',
    vm.mat === 'MeshLambertMaterial' && vm.flash === true, `mat=${vm.mat}`)
  check('E4 у настоящего ствола — свои кисти на точках хвата (vmHands)',
    vm.vmHands >= 4, `мешей рук=${vm.vmHands}`)
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_viewmodel.jpg', quality: 80, type: 'jpeg' })

  // огонь из настоящего ствола (снимок с вспышкой на дуле)
  await page.mouse.down()
  await sleep(500)
  await page.mouse.up()
  await sleep(300)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_fire.jpg', quality: 80, type: 'jpeg' })

  // ---------- F: боты на земле: хват + огонь + смерть ----------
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
  await sleep(1500)
  const aimState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const V3 = b.pos.constructor
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + 3.4, g.player.pos.y, g.player.pos.z + 3.4)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.speedNow = 0
    b.mesh.visible = true
    const anim = b.mesh.userData.soldier
    return anim.current === 'aim' ? 1 : null
  }), 30000)
  check('F1 боец на земле: боевая стойка (клип v79 жив)', !!aimState)
  const grip = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const rh = s.hands.rHand.getWorldPosition(new V())
    const lh = s.hands.lHand.getWorldPosition(new V())
    const gp = s.gun.getWorldPosition(new V())
    const span = +rh.distanceTo(lh).toFixed(2)
    // headless dt клампится — кроссфейд доигрывается дольше стены:
    // ждём УСТОЯВШИЙСЯ хват (как труп в v79 ждали состоянием)
    if (!(span > 0.22 && span < 0.7)) return null
    const mz = s.gun.getWorldDirection(new V()).multiplyScalar(-1)
    return {
      real: !!s.gun.userData.realGun,
      gunVis: s.gun.visible,
      span,
      gripDist: +gp.distanceTo(rh).toFixed(2),
      muzzleY: +mz.y.toFixed(2),
    }
  }), 60000)
  check('F2 у бота НАСТОЯЩАЯ винтовка, двухручный хват жив (кроссфейд доигран)',
    !!grip && grip.real && grip.gunVis && grip.span > 0.22 && grip.span < 0.7,
    `span=${grip ? grip.span : '?'} м, realGun=${grip ? grip.real : '?'} м`)
  check('F3 рукоять у правой кисти, дуло горизонтально вперёд',
    !!grip && grip.gripDist < 0.45 && Math.abs(grip.muzzleY) < 0.25,
    `рукоять=${grip ? grip.gripDist : '?'} м, дуло Y=${grip ? grip.muzzleY : '?'}`)
  await sleep(600)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_bot_aim.jpg', quality: 78, type: 'jpeg' })

  // бег с настоящей винтовкой (снимок)
  await page.evaluate(() => {
    window.__v80run = setInterval(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots[9]
      if (!b || !b.alive) { clearInterval(window.__v80run); return }
      b.state = 'roam'
      b.waypoint = g.player.pos.clone()
      b.target = null
    }, 120)
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_bot_run.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => clearInterval(window.__v80run))

  // лут-крупняк (снимок: настоящие стволы лежат)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    let best = null, bd = 1e9
    for (const e of g.loot.entities) {
      if (e.item.kind !== 'weapon' || !e.alive) continue
      const d = Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z)
      if (d < bd) { bd = d; best = e }
    }
    if (best) {
      g.player.pos.set(best.pos.x, g.player.pos.y, best.pos.z)
      g.player.pitch = 0.55
      g.update()
    }
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v80/v80_loot.jpg', quality: 80, type: 'jpeg' })

  // ---------- G: паритет лёгкости ----------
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
  const std = census.counts.MeshStandardMaterial ?? 0
  check('G1 Standard ≤25 (арсенал — Lambert, цензус не вырос)',
    std <= 25, `Standard=${std}`)
  check('G2 поздний кадр: calls < 1500 — как v78/v79',
    census.calls < 1500, `calls=${census.calls} tris=${census.tris}`)
  check('G3 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v80: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
