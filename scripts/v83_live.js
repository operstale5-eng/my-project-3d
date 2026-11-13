// v83_live.js — «ПЕРСОНАЖ + РАЗМЕР В КАДРЕ + НЕ ПРОСВЕЧИВАЮТСЯ».
// Жалоба игрока (дословно): «походу некоторые оружие все еще большие
// и приближены к лицу вот почему некоторые просвечиваются исправь
// это и добавь моего персонажа как эти боты».
// Числа:
//  A. ассеты: 19 GLB (200) + Swat + клипы (200)
//  B. тело игрока создано из кита ботов (скрыто в FP)
//  C. РАЗМЕР ПО ОРУЖИЮ: vmGun.scale по таблице v83 (пол 0.62),
//     дуло от камеры: М-416/РПК/АВМ ≤1.15 м (было 1.34/1.32/1.29),
//     AR-винтовки одинаково в кадре (разброс ≤0.25 м)
//  D. СТЕНА: игрок в 0.35 м от стены, дуло ГЕОМЕТРИЧЕСКИ за ней —
//     вьюмодель всё равно рисуется (слой 1 + clearDepth), камера
//     возвращает слой 0 после прохода
//  E. ADS: ствол ближе, НЕ за near-плоскостью
//  F. ПЕРСОНАЖ [X]: TP-вид — тело SWAT видно, вьюмодель скрыта;
//     ноги на pos игрока, лицом по курсу; камера за спиной;
//     ствол в руках настоящий; огонь → клип Firing; бег → Run;
//     обратно в FP — тело скрыто
//  G. паритет: early calls<1250, late calls<1600, Standard≤25,
//     ≥19 запросов, ошибок JS нет
// Снимки → download/v83/ (вьюмодель/стена/вид TP: стойка/бег/огонь)
const fs = require('fs')
const LOG = '/tmp/v83_live.log'
try { fs.mkdirSync('/home/z/my-project/download/v83', { recursive: true }) } catch {}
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

  // ---------- B: матч + тело игрока ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane' ? true : false))
  const swapped = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef?.current
    return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
  }), 90000)
  check('B1 кит загружен, боты пересобраны в SWAT', !!swapped)
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  const bodyReady = await waitFor(page, () => page.evaluate(() => {
    const g = window.__gameRef.current
    return g.playerChar && g.playerCharAnim ? true : false
  }), 60000)
  check('B2 тело игрока создано из кита ботов (playerChar/playerCharAnim)', !!bodyReady)
  const fpState = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode, charVis: g.playerChar.visible, vmVis: g.player.viewModel.visible,
      w: g.playerCharAnim.gun ? g.playerCharAnim.gun.name : null,
    }
  })
  // v84: контракт изменён — тело ВИДНО и в FP (голова скрыта, винтовка
  // тела спрятана): игрок видит себя взглядом вниз
  check('B3 старт в FP: тело ВИДНО (v84), вьюмодель видна',
    fpState.camMode === 'fp' && fpState.charVis === true && fpState.vmVis === true,
    `camMode=${fpState.camMode} тело=${fpState.charVis} vm=${fpState.vmVis}`)

  // ---------- канонический замер (протокол v80/v82) ----------
  const earlyPerf = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
  })
  await sleep(1500)

  // ---------- C: РАЗМЕР ПО ОРУЖИЮ (таблица v83) ----------
  // ожидаемый масштаб: пол 0.62 (руки не кукольные), потолок 1.08
  const EXPECT = {
    m416: 0.62, rpk: 0.62, awm: 0.62, kar98: 0.62, svd: 0.62, sks: 0.62,
    saiga12: 0.62, akm: 0.62, bizon: 0.62, s686: 0.62, s1897: 0.62,
    vss: 0.6313, val: 0.7101, ump: 0.6667, uzi: 0.9091, aks74u: 0.9395,
    p92: 0.7937, voron: 0.6944, nagant: 0.6614,
  }
  const scales = await page.evaluate(EXP => {
    const g = window.__gameRef.current
    const out = {}
    for (const id of Object.keys(EXP)) {
      g.player.inv.slots[0] = { weaponId: id, mag: 30, att: [] }
      g.player.inv.activeSlot = 0
      g.update(); g.update()
      out[id] = +g.player.vmGun.scale.x.toFixed(4)
    }
    return out
  }, EXPECT)
  const badS = Object.keys(EXPECT).filter(id => Math.abs(scales[id] - EXPECT[id]) > 0.025)
  check('C1 масштабы ВСЕХ 19 стволов = таблица v83 (пол 0.62)',
    badS.length === 0, `нарушений=${badS.length} ${badS.map(b => b + ':' + scales[b]).join(', ')}`)
  // дуло от камеры (вспышка стоит на дуле): «большие» v82 ужаты
  const muzzle = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const dist = id => {
      g.player.inv.slots[0] = { weaponId: id, mag: 30, att: [] }
      g.player.inv.activeSlot = 0
      for (let k = 0; k < 6; k++) g.update()
      const model = g.player.weaponModels.get(id)
      const fl = model && model.getObjectByName('flash')
      if (!fl) return null
      return +fl.getWorldPosition(new V()).sub(g.camera.position).length().toFixed(3)
    }
    return { m416: dist('m416'), rpk: dist('rpk'), awm: dist('awm'),
      aks74u: dist('aks74u'), uzi: dist('uzi'), p92: dist('p92') }
  })
  check('C2 «большие» ужаты: М-416/РПК/АВМ дуло ≤1.15 м от камеры (было 1.34/1.32/1.29)',
    muzzle.m416 > 0.9 && muzzle.m416 <= 1.15 && muzzle.rpk <= 1.16 && muzzle.awm <= 1.16,
    `M416=${muzzle.m416} РПК=${muzzle.rpk} АВМ=${muzzle.awm}`)
  check('C3 AR-винтовки одинаково в кадре (М-416 против АКС-74У ≤0.25 м)',
    Math.abs(muzzle.m416 - muzzle.aks74u) <= 0.25,
    `M416=${muzzle.m416} АКС74У=${muzzle.aks74u} разброс=${Math.abs(muzzle.m416 - muzzle.aks74u).toFixed(2)}`)
  check('C4 компактные: АКС-74У/УЗИ/П-92 ≤0.95 м от камеры',
    muzzle.aks74u <= 0.95 && muzzle.uzi <= 0.85 && muzzle.p92 <= 0.7,
    `АКС74У=${muzzle.aks74u} УЗИ=${muzzle.uzi} П92=${muzzle.p92}`)
  // снимок нового размера (М-416, HIP)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    g.player.ads = false
    g.player.pitch = -0.08; g.player.yaw = 2.2
    for (let k = 0; k < 8; k++) g.update()
  })
  await sleep(600)
  await page.screenshot({ path: '/home/z/my-project/download/v83/v83_vm_m416.jpg', quality: 80, type: 'jpeg' })

  // ---------- E: ADS — ствол ближе, НЕ за near-плоскостью ----------
  const adsM = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    g.player.ads = true
    for (let k = 0; k < 10; k++) g.update()
    const model = g.player.weaponModels.get('m416')
    const fl = model.getObjectByName('flash')
    const d = +fl.getWorldPosition(new V()).sub(g.camera.position).length().toFixed(3)
    g.player.ads = false
    for (let k = 0; k < 10; k++) g.update()
    return d
  })
  check('E1 ADS: дуло ближе, глубина > near-плоскости (0.05 м)',
    adsM > 0.05 && adsM < muzzle.m416, `ads=${adsM} hip=${muzzle.m416}`)

  // ---------- D: СТЕНА — дуло за стеной, но НЕ «просвечивается» ----------
  // ищем ближайшую стену вокруг (скан yaw, до 40 м), ставим игрока
  // в 0.35 м от неё (движем НАЗАД вдоль свободного луча)
  const wall = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const eye0 = g.player.eyePos()
    const tries = []
    for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.13) {
      g.player.yaw = yaw; g.player.pitch = 0
      g.update()
      const d = g.camera.getWorldDirection(new V())
      const hit = window.__rc(eye0, d, 40)
      if (hit && hit.dist > 1 && hit.dist < 40) {
        // глаз — в 0.35 м от стены (движем игрока ВПЕРЁД к стене)
        g.player.pos.addScaledVector(d, hit.dist - 0.35)
        g.update()
        const eye1 = g.player.eyePos()
        const d1 = g.camera.getWorldDirection(new V())
        const hit1 = window.__rc(eye1, d1, 5)
        tries.push(+((hit1 && hit1.dist) || -1).toFixed(2))
        if (hit1 && hit1.dist > 0.25 && hit1.dist < 0.7) {
          return { yaw: +yaw.toFixed(2), wallDist: +hit1.dist.toFixed(2) }
        }
      }
    }
    return null
  })
  check('D1 игрок поставлен к стене вплотную (0.3–0.6 м)', !!wall && wall.wallDist > 0.3 && wall.wallDist < 0.6,
    wall ? `yaw=${wall.yaw} стена=${wall.wallDist} м` : 'стена не найдена')
  const wallState = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const model = g.player.weaponModels.get('m416')
    const fl = model.getObjectByName('flash')
    const muz = +fl.getWorldPosition(new V()).sub(g.camera.position).length().toFixed(3)
    const d = g.camera.getWorldDirection(new V())
    const hit = window.__rc(g.player.eyePos(), d, 8)
    const merged = model.getObjectByName('merged')
    let vmMask = 0
    g.player.viewModel.traverse(o => { if (o.isMesh && !vmMask) vmMask = o.layers.mask })
    return {
      vmVis: g.player.viewModel.visible, muz,
      wallDist: hit ? +hit.dist.toFixed(2) : null,
      vmMask, camMask: g.camera.layers.mask, near: g.camera.near,
    }
  })
  check('D2 дуло ГЕОМЕТРИЧЕСКИ за стеной (просвечивало бы в v82)',
    wallState.wallDist != null && wallState.muz > wallState.wallDist,
    `дуло=${wallState.muz} м, стена=${wallState.wallDist} м`)
  check('D3 вьюмодель видна и на СЛОЕ 1 (mask=2), камера вернулась на слой 0',
    wallState.vmVis === true && wallState.vmMask === 2 && wallState.camMask === 1,
    `vm=${wallState.vmVis} mask=${wallState.vmMask} cam=${wallState.camMask}`)
  check('D4 near-плоскость восстановлена после прохода (0.1)',
    wallState.near > 0.09 && wallState.near < 0.12, `near=${wallState.near}`)
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v83/v83_wall.jpg', quality: 80, type: 'jpeg' })

  // ---------- F: ПЕРСОНАЖ [X] — вид от третьего лица ----------
  await page.keyboard.press('KeyX')
  await sleep(500)
  const tp1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const anim = g.playerCharAnim
    const rotD = (((g.playerChar.rotation.y - g.player.yaw) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    const eye = g.player.eyePos()
    const camD = +g.camera.position.distanceTo(eye).toFixed(2)
    const fwd = g.camera.getWorldDirection(new V())
    const behind = +fwd.dot(g.camera.position.clone().sub(eye).normalize()).toFixed(2)
    return {
      camMode: g.camMode, charVis: g.playerChar.visible, vmVis: g.player.viewModel.visible,
      samePos: Math.abs(g.playerChar.position.x - g.player.pos.x) < 0.01 && Math.abs(g.playerChar.position.z - g.player.pos.z) < 0.01,
      rotD: +rotD.toFixed(2), camD, behind,
      gunReal: anim.gun ? !!anim.gun.userData.realGun : false, gunVis: anim.gun ? anim.gun.visible : false,
      cur: anim.current,
    }
  })
  check('F1 [X] включил TP: тело видно, вьюмодель скрыта',
    tp1.camMode === 'tp' && tp1.charVis === true && tp1.vmVis === false,
    `camMode=${tp1.camMode} тело=${tp1.charVis} vm=${tp1.vmVis}`)
  check('F2 тело на позиции игрока, лицом по курсу (+180°)',
    tp1.samePos && Math.abs(tp1.rotD - Math.PI) < 0.05, `rotΔ=${tp1.rotD} pos=${tp1.samePos}`)
  check('F3 камера за спиной (дист>1.2 м, сзади взгляда)',
    tp1.camD > 1.2 && tp1.behind < -0.5, `дист=${tp1.camD} сзади=${tp1.behind}`)
  check('F4 ствол в руках тела — настоящий, в стойке',
    tp1.gunReal && tp1.gunVis, `real=${tp1.gunReal} vis=${tp1.gunVis} поза=${tp1.cur}`)
  await sleep(1300)
  await page.screenshot({ path: '/home/z/my-project/download/v83/v83_tp_stand.jpg', quality: 80, type: 'jpeg' })

  // огонь: окно «стреляет» → клип Firing
  const fireAnim = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.playerCharFireT = 0.6
    g.update(); g.update()
    return g.playerCharAnim.current
  })
  check('F5 выстрел → клип Firing (тело дёргается с отдачей)', fireAnim === 'fire', `поза=${fireAnim}`)
  await sleep(600)
  await page.screenshot({ path: '/home/z/my-project/download/v83/v83_tp_fire.jpg', quality: 80, type: 'jpeg' })

  // бег: сначала возвращаем игрока из «стенного» теста D на открытое
  // место (W в стену = стоять на месте), затем держим W и гоняем кадры
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.yaw = 2.2; g.player.pitch = 0
    g.update(); g.update()
  })
  await page.keyboard.down('KeyW')
  const runAnim = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, speed: +g.playerCharSpeed.toFixed(1) }
  })
  await sleep(500)   // RAF дорисовывает бегущую позу (W ещё зажата)
  await page.screenshot({ path: '/home/z/my-project/download/v83/v83_tp_run.jpg', quality: 80, type: 'jpeg' })
  await page.keyboard.up('KeyW')
  await sleep(400)
  check('F6 бег → клип Run (шаги в темпе скорости)', runAnim.pose === 'run' || runAnim.pose === 'walk',
    `поза=${runAnim.pose} скорость=${runAnim.speed} м/с`)

  // обратно в FP
  await page.keyboard.press('KeyX')
  await sleep(500)
  const fp2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { camMode: g.camMode, charVis: g.playerChar.visible, vmVis: g.player.viewModel.visible }
  })
  check('F7 [X] обратно в FP: тело ВИДНО (v84), вьюмодель вернулась',
    fp2.camMode === 'fp' && fp2.charVis === true && fp2.vmVis === true,
    `camMode=${fp2.camMode} тело=${fp2.charVis} vm=${fp2.vmVis}`)

  // ---------- G: паритет ----------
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
  check('G1 материалы: Lambert сотни, Standard ≤ 25',
    lam >= 600 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('G2 канонический ракурс сразу после посадки: calls < 1250 (мир+вьюмодель)',
    earlyPerf.calls < 1250, `calls=${earlyPerf.calls} tris=${earlyPerf.tris}`)
  check('G3 поздний кадр: calls < 1600', census.calls < 1600, `calls=${census.calls} tris=${census.tris}`)
  check('G4 браузер подгрузил арсенал (≥19 запросов)', gunReqs >= 19, `запросов=${gunReqs}`)
  check('G5 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v83: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
