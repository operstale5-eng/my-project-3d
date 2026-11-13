// v78_live.js — живой тест v78 «ШТУРМОВИК»: анимированные Mixamo-солдаты.
//  A. /models/Soldier.glb отдаётся dev-сервером (200, магия glTF)
//  B. классический БР: свап всех 29 ботов в скелетных солдат
//     (SkinnedMesh, общий Lambert — Standard не растёт)
//  C. в салоне: Idle, mixer реально тикает (time растёт), фазы
//     ботов разбросаны (не маршируют строем)
//  D. синхронизация клипов с состоянием/скоростью:
//     freefall → TPose; roam (5.8 м/с) → Run, timeScale ≈ 5.8/4.75;
//     camp (стоит) → Idle
//  E. оружие в правой кисти (косточка mixamorig:RightHand), вспышка
//     на месте
//  F. паритет лёгкости: цензус материалов, draw calls, без ошибок JS
const fs = require('fs')
const LOG = '/tmp/v78_live.log'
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
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- A: ассет ----------
  const asset = await page.evaluate(async () => {
    const r = await fetch('/models/Swat.fbx')
    const b = await r.arrayBuffer()
    return { status: r.status, size: b.byteLength, head: Array.from(new Uint8Array(b.slice(0, 13))) }
  })
  const headStr = asset.head.map(c => String.fromCharCode(c)).join('')
  check('A1 /models/Swat.fbx отдаётся (200, ~5.7 МБ, Kaydara FBX)',
    asset.status === 200 && asset.size > 4_000_000 && headStr === 'Kaydara FBX B',
    `status=${asset.status} size=${(asset.size / 1e6).toFixed(2)}МБ`)

  // ---------- B: свап ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
  }), 60000)
  check('B1 GLB загружен и все боты пересобраны в солдат', !!swapped)

  const census0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    let soldiers = 0, skinned = 0, nonSoldier = 0, soldierLambert = 0, soldierStandard = 0
    for (const b of g.bots.bots) {
      if (b.mesh.userData.soldier) soldiers++
      else nonSoldier++
      b.mesh.traverse(o => {
        if (o.isSkinnedMesh) skinned++
        if (o.isMesh && o.isSkinnedMesh) {
          const t = (Array.isArray(o.material) ? o.material[0] : o.material).type
          if (t === 'MeshLambertMaterial') soldierLambert++
          if (t === 'MeshStandardMaterial') soldierStandard++
        }
      })
    }
    return { soldiers, nonSoldier, skinned, soldierLambert, soldierStandard }
  })
  check('B2 29 солдат, у каждого скелетный меш (SkinnedMesh)',
    census0.soldiers === 29 && census0.nonSoldier === 0 && census0.skinned >= 29,
    `солдат=${census0.soldiers} skinned=${census0.skinned}`)
  check('B3 закон лёгкости: тела солдат — LAMBERT, Standard не появился',
    census0.soldierLambert >= 58 && census0.soldierStandard === 0,
    `Lambert=${census0.soldierLambert} Standard=${census0.soldierStandard}`)

  // ---------- C: салон ----------
  await sleep(2500)
  const cabin = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[0]
    const anim = b.mesh.userData.soldier
    return { current: anim.current, time: anim.mixer.time, state: b.state, y: b.mesh.position.y, visible: b.mesh.visible }
  })
  check('C1 в салоне: на лавке играет Sitting_Idle', cabin.current === 'sit' && cabin.state === 'inplane',
    `clip=${cabin.current} state=${cabin.state}`)
  await sleep(1200)
  const cabin2 = await page.evaluate(() => window.__gameRef.current.bots.bots[0].mesh.userData.soldier.mixer.time)
  check('C2 mixer тикает (time растёт)', cabin2 > cabin.time, `${cabin.time.toFixed(2)}→${cabin2.toFixed(2)}`)
  const phases = await page.evaluate(() => {
    const g = window.__gameRef.current
    const s = new Set()
    for (const b of g.bots.bots.slice(0, 14)) {
      const a = b.mesh.userData.soldier.actions.aim
      s.add(Math.floor((a.time % a.getClip().duration) * 10) / 10)
    }
    return s.size
  })
  check('C3 фазы у ботов разные (строй не марширует синхронно)', phases >= 8, `различных=${phases}/14`)
  // (v79: фазы считаются по клипу стойки aim)

  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v78/v78_plane.jpg', quality: 72, type: 'jpeg' })

  // ---------- D: синхронизация клипов ----------
  // D1: freefall → Fall_A_Loop (бот прямо у игрока — куллер дальних
  // ботов гасит видимость каждый кадр, mixer бы не тикал)
  const fallClip = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[5]
    b.alive = true
    b.pos.set(g.player.pos.x + 6, g.player.pos.y + 14, g.player.pos.z + 6)
    b.state = 'freefall'; b.stateTimer = 5; b.mesh.visible = true
    const c = b.mesh.userData.soldier.current
    return c === 'fall' ? c : null
  }), 15000)
  check('D1 свободное падение → Fall_A_Loop (поза прыгука)', fallClip === 'fall', `clip=${fallClip}`)

  // игрок прыгает и приземляется (ускоренная посадка, как v77)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    return g.player.state === 'freefall' || g.player.state === 'parachute' || g.player.state === 'ground'
  }), 30000)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-120, 2.2, 60); g.player.setState('ground')
    g.player.yaw = 2.6; g.player.pitch = 0.03
    g.update()
  })
  await sleep(2000)

  // D2: roam (5.8 м/с) → Run + timeScale ≈ 5.8/4.75 ≈ 1.22
  const runState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[3]
    const V3 = b.pos.constructor
    b.alive = true
    b.pos.set(g.player.pos.x + 8, g.player.pos.y + 1, g.player.pos.z + 8)
    b.state = 'roam'; b.stateTimer = 60
    b.waypoint = new V3(b.pos.x + 300, 0, b.pos.z + 300)
    b.mesh.visible = true
    const anim = b.mesh.userData.soldier
    return anim.current === 'run'
      ? { current: anim.current, ts: anim.actions.run.timeScale, v: b.speedNow, ref: anim.refs.run }
      : null
  }), 20000)
  check('D2 бег (roam, ~5.8 м/с) → клип Rifle_Run', !!runState && runState.current === 'run',
    `clip=${runState && runState.current} v=${runState && runState.v && runState.v.toFixed(1)}`)
  check('D3 timeScale = скорость/замер клипа (референс динамический)',
    !!runState && Math.abs(runState.ts - runState.v / runState.ref) < 0.3,
    `timeScale=${runState && runState.ts && runState.ts.toFixed(2)} ref=${runState && runState.ref.toFixed(2)}`)
  await sleep(600)
  await page.screenshot({ path: '/home/z/my-project/download/v78/v78_run.jpg', quality: 72, type: 'jpeg' })

  // D4: camp (стоит) → боевая стойка Rifle_Aiming_Idle
  const idleState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[7]
    b.alive = true
    b.pos.set(g.player.pos.x + 5, g.player.pos.y, g.player.pos.z + 5)
    b.state = 'camp'; b.stateTimer = 30; b.waypoint = null
    b.mesh.visible = true
    const anim = b.mesh.userData.soldier
    return anim.current === 'aim' ? { c: anim.current } : null
  }), 15000)
  check('D4 стоит (camp) → Rifle_Aiming_Idle', !!idleState && idleState.c === 'aim')

  // крупный план: игрок вплотную к стоящему солдату
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[7]
    const dx = b.pos.x - g.player.pos.x, dz = b.pos.z - g.player.pos.z
    g.player.pos.set(b.pos.x - Math.sin(1.2) * 3.2, b.pos.y + 1.6, b.pos.z - Math.cos(1.2) * 3.2)
    g.player.yaw = 1.2; g.player.pitch = -0.05
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v78/v78_hold.jpg', quality: 72, type: 'jpeg' })

  // ---------- E: оружие в руках (v79: рукоять у правой кисти) ----------
  const gunProbe = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[0]
    // имена у FBX-персонажа почищены от «mixamorig:»
    const hand = b.mesh.getObjectByName('mixamorigRightHand')
    const gun = b.mesh.getObjectByName('gun')
    const flash = gun && gun.getObjectByName('flash')
    const gw = gun ? gun.getWorldPosition(b.mesh.position.clone()) : null
    const hw = hand ? hand.getWorldPosition(b.mesh.position.clone()) : null
    return { gun: !!gun, flash: !!flash, hand: !!hand, dist: gw && hw ? gw.distanceTo(hw) : -1 }
  })
  check('E1 винтовка у правой кисти (рукоять в ладони), вспышка на месте',
    gunProbe.gun && gunProbe.flash && gunProbe.hand && gunProbe.dist < 0.5,
    `дистанция дуло-кисть=${gunProbe.dist.toFixed(2)} м`)

  // ---------- F: паритет лёгкости ----------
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
  check('F1 материалы: Lambert ~630-760 (тела солдат — Lambert), Standard ≤25',
    lam >= 630 && lam <= 760 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('F2 draw calls < 1500 (солдат ≈ 4 меша вместо ~8 у ящик-бота)',
    census.calls < 1500, `calls=${census.calls} tris=${census.tris}`)
  check('F3 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
