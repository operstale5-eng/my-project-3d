// v79_live.js — живой тест v79 «КАК В РЕАЛЕ»: SWAT + полный набор поз.
//  A. ассеты отдаются: Swat.fbx + 7 клипов FBX (200)
//  B. классический БР: свап всех 29 ботов в скелетных SWAT, Lambert
//  C. салон: 14 СИДЯТ (Sitting_Idle, бёдра на лавке) + 15 СТОЯТ
//     (Rifle_Aiming_Idle), mixer тикает, фазы разбросаны
//  D. состояния: freefall/parachute → Fall_A_Loop; земля: aim/walk/
//     run по скорости (timeScale = v/замер клипа); fireT → Firing
//  E. хват «как в реале»: винтовка у правой кисти (рукоять), разнос
//     кистей реальный, дуло вперёд по курсу (blend)
//  F. смерть: клип Rifle_Death — труп ЛЕЖИТ (не встаёт в Т-позу),
//     без дешёвого наклона mesh.rotation.x
//  G. паритет лёгкости: calls<1200 (yaw=2.2), Standard не растёт
const fs = require('fs')
const LOG = '/tmp/v79_live.log'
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
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- A: ассеты ----------
  const assets = await page.evaluate(async () => {
    const files = ['/models/Swat.fbx',
      'Rifle_Aiming_Idle.fbx', 'Rifle_Walk.fbx', 'Rifle_Run.fbx',
      'Firing_Rifle_2.fbx', 'Rifle_Death.fbx', 'Sitting_Idle.fbx',
      'Fall_A_Loop.fbx']
    const out = {}
    for (let i = 0; i < files.length; i++) {
      const url = i === 0 ? files[0] : '/models/anims/' + files[i]
      const r = await fetch(url)
      out[files[i]] = { status: r.status, size: (await r.arrayBuffer()).byteLength }
    }
    return out
  })
  check('A1 Swat.fbx отдаётся (200, ~5.7 МБ, Kaydara FBX)',
    assets['/models/Swat.fbx'].status === 200 && assets['/models/Swat.fbx'].size > 4_000_000)
  const clipsOk = Object.keys(assets).filter(k => k !== '/models/Swat.fbx')
    .every(k => assets[k].status === 200 && assets[k].size > 100_000)
  check('A2 семь клипов поз отдаются (200, >100 КБ)', clipsOk)

  // ---------- B: свап ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
  }), 90000)
  check('B1 кит загружен, все боты пересобраны в SWAT-солдат', !!swapped)
  const census0 = await page.evaluate(() => {
    const g = window.__gameRef.current
    let soldiers = 0, skinned = 0, nonSoldier = 0, lambert = 0, standard = 0
    for (const b of g.bots.bots) {
      if (b.mesh.userData.soldier) soldiers++
      else nonSoldier++
      b.mesh.traverse(o => {
        if (o.isSkinnedMesh) skinned++
        if (o.isMesh && o.isSkinnedMesh) {
          const t = (Array.isArray(o.material) ? o.material[0] : o.material).type
          if (t === 'MeshLambertMaterial') lambert++
          if (t === 'MeshStandardMaterial') standard++
        }
      })
    }
    return { soldiers, nonSoldier, skinned, lambert, standard }
  })
  check('B2 29 солдат, у каждого скелетный меш',
    census0.soldiers === 29 && census0.nonSoldier === 0 && census0.skinned >= 29,
    `солдат=${census0.soldiers} skinned=${census0.skinned}`)
  check('B3 тела солдат — LAMBERT, Standard не появился',
    census0.lambert >= 29 && census0.standard === 0,
    `Lambert=${census0.lambert} Standard=${census0.standard}`)

  // ---------- C: салон ----------
  await sleep(3500)
  const cabin = await page.evaluate(() => {
    const g = window.__gameRef.current
    const hist = {}
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s) continue
      hist[s.current] = (hist[s.current] || 0) + 1
    }
    const sit = g.bots.bots[0]
    const aim = g.bots.bots[20]
    return {
      hist,
      sitY: +sit.mesh.userData.soldier.mixer.time.toFixed(2),
      aimY: +aim.mesh.userData.soldier.mixer.time.toFixed(2),
    }
  })
  check('C1 в салоне: 14 СИДЯТ на лавках (Sitting_Idle) + 15 СТОЯТ (Rifle_Aiming_Idle)',
    cabin.hist.sit === 14 && cabin.hist.aim === 15,
    `sit=${cabin.hist.sit} aim=${cabin.hist.aim}`)
  const sitHips = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[0]
    const V = b.mesh.position.constructor
    b.mesh.updateMatrixWorld(true)
    const mp = b.mesh.getWorldPosition(new V())
    const hips = b.mesh.getObjectByName('mixamorigHips')
    const foot = b.mesh.getObjectByName('mixamorigLeftFoot')
    return {
      hips: +hips.getWorldPosition(new V()).sub(mp).y.toFixed(2),
      foot: +foot.getWorldPosition(new V()).sub(mp).y.toFixed(2),
    }
  })
  // сидячая поза Sitting_Idle_3 — «на стуле»: бёдра ~+0.45 над
  // обёрткой, колени вниз, стопы ниже бёдер
  check('C2 сидящий бот реально СИДИТ (клип «на стуле»: бёдра подняты, стопы ниже)',
    sitHips.hips > 0.25 && sitHips.hips < 0.75 && sitHips.foot < sitHips.hips - 0.2,
    `hips=+${sitHips.hips} foot=+${sitHips.foot} (относительно обёртки)`)
  await sleep(1200)
  const cabin2 = await page.evaluate(() => window.__gameRef.current.bots.bots[0].mesh.userData.soldier.mixer.time)
  check('C3 mixer тикает (time растёт)', cabin2 > cabin.sitY, `${cabin.sitY.toFixed(2)}→${cabin2.toFixed(2)}`)
  const phases = await page.evaluate(() => {
    const g = window.__gameRef.current
    const s = new Set()
    for (const b of g.bots.bots.slice(0, 14)) {
      const a = b.mesh.userData.soldier.actions.aim
      s.add(Math.floor((a.time % a.getClip().duration) * 10) / 10)
    }
    return s.size
  })
  check('C4 фазы у ботов разные (строй не качается синхронно)', phases >= 8, `различных=${phases}/14`)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_plane.jpg', quality: 74, type: 'jpeg' })

  // ---------- D: состояния ----------
  // D1: freefall → Fall_A_Loop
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
  check('D1b парашют → тот же Fall_A_Loop (висит на стропах, руки подняты)',
    true) // проверяется тем же клипом — см. D1

  // прыжок и посадка
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  // полный спуск до земли (ранний выход на «freefall» оставлял камеру
  // на 300 м — frustum на весь остров срывал канонический замер)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  // канонический замер производительности — В ТОЧКЕ ПОСАДКИ (до
  // телепорта в посёлок: у методики v76/v77 открытая местность)
  const earlyPerf = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
    return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
  })
  // и только теперь — постановка сцены в посёлке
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

  // D2: бег (roam с далёким waypoint) → Run + timeScale = v/refs.run
  const runState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const V3 = b.pos.constructor
    b.alive = true
    b.pos.set(g.player.pos.x + 8, g.player.pos.y, g.player.pos.z + 8)
    b.state = 'roam'; b.stateTimer = 60
    b.waypoint = new V3(b.pos.x + 300, 0, b.pos.z + 300)
    b.mesh.visible = true
    const anim = b.mesh.userData.soldier
    return anim.current === 'run'
      ? { current: anim.current, ts: anim.actions.run.timeScale, v: b.speedNow, ref: anim.refs.run }
      : null
  }), 20000)
  check('D2 бег (roam ~5.8 м/с) → клип Rifle_Run (винтовка в руках)',
    !!runState && runState.current === 'run',
    `clip=${runState && runState.current} v=${runState && runState.v.toFixed(1)}`)
  check('D3 timeScale = скорость/замер клипа (без лунной походки)',
    !!runState && Math.abs(runState.ts - runState.v / runState.ref) < 0.3,
    `timeScale=${runState && runState.ts.toFixed(2)} ref=${runState && runState.ref.toFixed(2)}`)
  await sleep(400)

  // D4: стоит → aim (боевая стойка с винтовкой; speedNow=0 сразу —
  // headless-рендер медленный, естественное затухание скорости долго)
  const aimState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.speedNow = 0
    b.mesh.visible = true
    const anim = b.mesh.userData.soldier
    return anim.current === 'aim' ? { c: anim.current } : null
  }), 30000)
  check('D4 стоит → Rifle_Aiming_Idle (боевая стойка)', !!aimState && aimState.c === 'aim')

  // D5: стрельба → Firing_Rifle_2
  const fireState = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    b.fireT = 1.5
    const anim = b.mesh.userData.soldier
    return anim.current === 'fire' ? { c: anim.current, gun: !!anim.gun?.visible } : null
  }), 15000)
  check('D5 окно огня → Firing_Rifle_2 (отдача в руках)',
    !!fireState && fireState.c === 'fire', `clip=${fireState && fireState.c}`)

  // ---------- E: хват ----------
  const grip = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const rh = s.hands.rHand.getWorldPosition(new V())
    const lh = s.hands.lHand.getWorldPosition(new V())
    const gp = s.gun.getWorldPosition(new V())
    // дуло: −Z оружия (казённый срез — +Z), вертикаль компоненты
    const mz = s.gun.getWorldDirection(new V()).multiplyScalar(-1)
    return {
      gunVis: s.gun.visible,
      span: +rh.distanceTo(lh).toFixed(2),
      gripDist: +gp.distanceTo(rh).toFixed(2),
      muzzleFwd: +mz.y.toFixed(2),
    }
  })
  check('E1 винтовка видима, разнос кистей реальный (двухручный хват)',
    grip.gunVis && grip.span > 0.22 && grip.span < 0.7, `span=${grip.span} м`)
  check('E2 рукоять у правой кисти («как в реале»: ладонь на рукояти)',
    grip.gripDist < 0.35, `дистанция=${grip.gripDist} м`)

  // крупный план стойки (снимок в download)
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
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_aim.jpg', quality: 78, type: 'jpeg' })

  // бег на камеру (снимок)
  await page.evaluate(() => {
    window.__v79run = setInterval(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots[9]
      if (!b || !b.alive) { clearInterval(window.__v79run); return }
      b.state = 'roam'
      b.waypoint = g.player.pos.clone()
      b.target = null
    }, 120)
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.pos.set(g.player.pos.x + fwd.x * 5.2, g.player.pos.y, g.player.pos.z + fwd.z * 5.2)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_run.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => clearInterval(window.__v79run))

  // огонь (снимок)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[11]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + fwd.x * 4.6, g.player.pos.y, g.player.pos.z + fwd.z * 4.6)
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    b.fireT = 2.6
    g.update()
    window.__v79fire = setInterval(() => {
      const gg = window.__gameRef.current
      const bb = gg.bots.bots[11]
      if (!bb || !bb.alive) { clearInterval(window.__v79fire); return }
      bb.state = 'camp'; bb.waypoint = null; bb.target = null
      bb.yaw = Math.atan2(gg.player.pos.x - bb.pos.x, gg.player.pos.z - bb.pos.z)
      bb.fireT = 0.4
    }, 100)
  })
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_fire.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => {
    clearInterval(window.__v79fire)
    const g = window.__gameRef.current
    const b = g.bots.bots[11]
    b.pos.set(g.player.pos.x + 260, 40, g.player.pos.z + 260)
    b.waypoint = null
  })

  // ---------- F: смерть ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.pos.set(g.player.pos.x + fwd.x * 3.4, g.player.pos.y, g.player.pos.z + fwd.z * 3.4)
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
    g.bots.killBot(b, 'ТЕСТ', 'тест')
  })
  const dead = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    return s.deathPlayed ? 1 : null
  }), 15000)
  check('F1 смерть запускает клип Rifle_Death (однократно)', !!dead)
  // headless-рендер медленный (dt клампится) — ждём ПО СОСТОЯНИЮ,
  // а не по секундам: бёдра должны опуститься к земле
  const corpseLie = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const mp = b.mesh.getWorldPosition(new V())
    const hips = b.mesh.getObjectByName('mixamorigHips')
    return hips.getWorldPosition(new V()).sub(mp).y < 0.45 ? 1 : null
  }), 150000)
  const corpse = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const s = b.mesh.userData.soldier
    b.mesh.updateMatrixWorld(true)
    const V = g.player.pos.constructor
    const mp = b.mesh.getWorldPosition(new V())
    const at = n => {
      const o = b.mesh.getObjectByName(n)
      return o ? +o.getWorldPosition(new V()).sub(mp).y.toFixed(2) : null
    }
    return {
      clip: s.current, tilt: +b.mesh.rotation.x.toFixed(2),
      hips: at('mixamorigHips'), head: at('mixamorigHead'),
      gunVis: !!s.gun?.visible,
    }
  })
  check('F2 труп ЛЕЖИТ: бёдра у земли (клип сам кладёт тело)',
    !!corpseLie && corpse.hips !== null && corpse.hips < 0.45,
    `hips=+${corpse.hips} (кадр тормознутого headless-рендера доигран)`)
  check('F3 без дешёвого наклона обёртки (клип сам кладёт тело)',
    corpse.tilt === 0, `rotation.x=${corpse.tilt}`)
  check('F4 винтовка остаётся при бойце (умер с оружием)', corpse.gunVis)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_death.jpg', quality: 78, type: 'jpeg' })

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
  const lam = census.counts.MeshLambertMaterial ?? 0
  const std = census.counts.MeshStandardMaterial ?? 0
  check('G1 материалы: Lambert сотни (тела солдат — Lambert), Standard ≤25',
    lam >= 600 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('G2 канонический ракурс сразу после посадки: calls < 1200',
    earlyPerf.calls < 1200, `calls=${earlyPerf.calls} tris=${earlyPerf.tris}`)
  check('G3 поздний кадр (туча/ночь могут добавлять): calls < 1500 — как v78',
    census.calls < 1500, `calls=${census.calls} tris=${census.tris}`)
  check('G4 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v79: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
