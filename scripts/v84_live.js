// v84_live.js — «ВИД ВОССТАНОВЛЕН + ДВИЖЕНИЯ + ПРИКЛАД + ЛЕГЧЕ КАДР».
// Жалобы игрока (дословно):
//  A) «вид от первого лица не видно» — КРИТ-БАГ v83: второй проход
//     вьюмодели стирал мировой проход (scene.background-цвет ставит
//     forceClear). Мир в FP + ТЕЛО ИГРОКА должны быть видны.
//  B) «при 3 лица возле рук от нового облика видна старые руки» —
//     «бокс у подмышки» был приклад М-416 сквозь плечо; приклад
//     теперь прижимается к плечевой кости (±6 см).
//  C) «добавь анимации прыжка, вправо влево назад и т е» — клипы
//     jump/strafeL/strafeR/back/crouch×2/prone (14 клипов в ките).
//  D) «фпс и рендер иногда падают» — тени через кадр + выкл во 2-м
//     проходе + retina-потолок 1.5: средний кадр ~40 мс против ~860
//     (замер v84_diag в том же окружении).
// Снимки → download/v84/ + README
const fs = require('fs')
const LOG = '/tmp/v84_live.log'
try { fs.mkdirSync('/home/z/my-project/download/v84', { recursive: true }) } catch {}
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
}
async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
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
  const [swat, jump, strl, back, crouch, prone] = await Promise.all([
    httpGet('/models/Swat.fbx'), httpGet('/models/anims/Rifle_Jump.fbx'),
    httpGet('/models/anims/Rifle_Side_Step_L.fbx'), httpGet('/models/anims/Rifle_Back_Run.fbx'),
    httpGet('/models/anims/Rifle_Crouch_Walk.fbx'), httpGet('/models/anims/Rifle_Prone.fbx'),
  ])
  check('A1 Swat + 5 новых клипов отдаются (200)',
    swat.status === 200 && [jump, strl, back, crouch, prone].every(c => c.status === 200 && c.size > 100000),
    `Swat=${swat.status} jump=${jump.status}/${jump.size}`)

  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CON: ' + m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  const bodyReady = await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)
  check('B1 тело игрока создано', !!bodyReady)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 2.2; g.player.pitch = -0.06
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 250, 40, t.z + 250); b.waypoint = null } }
    g.player.inv.slots[0] = { weaponId: 'm416', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['556'] = 180
    for (let k = 0; k < 10; k++) g.update()
  })
  await sleep(900)

  // ---------- B: МИР ВИДЕН В FP (КРИТ-БАГ v83) ----------
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_fp_world.png' })
  {
    const { execSync } = require('child_process')
    const distinct = execSync(`python3 -c "
from PIL import Image
img = Image.open('/home/z/my-project/download/v84/v84_fp_world.png').convert('RGB')
c = img.crop((300, 200, 900, 450))  # центр кадра — город/земля, не небо и не HUD
cols = set(c.getdata())
print(len(cols))
"`).toString().trim()
    check('B2 МИР ВИДЕН В FP: ≥800 различных цветов в центре кадра '
      + '(баг v83 давал плоский фон неба ~единицы)',
      +distinct >= 800, `цветов=${distinct}`)
  }

  // ---------- C: FP-тело ----------
  const fpState = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      charVis: g.playerChar.visible, fpBody: g.playerCharAnim.fpBody,
      heads: g.playerCharHeads.map(h => h.visible),
      gunVis: g.playerCharAnim.gun.visible, vmVis: g.player.viewModel.visible,
      clips: Object.keys(g.playerCharAnim.actions).length,
    }
  })
  check('C1 ТЕЛО ВИДНО В FP (жалоба «не видно»)', fpState.charVis === true)
  check('C2 голова скрыта, винтовка тела спрятана (ствует = вьюмодель)',
    fpState.heads.every(h => h === false) && fpState.fpBody === true && fpState.gunVis === false,
    `heads=${fpState.heads} gun=${fpState.gunVis}`)
  check('C3 14 клипов в ките', fpState.clips === 14, `клипов=${fpState.clips}`)
  check('C4 вьюмодель на месте', fpState.vmVis === true)
  // взгляд вниз — своё тело
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -1.15
    for (let k = 0; k < 4; k++) g.update()
  })
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_fp_body.jpg', quality: 85, type: 'jpeg' })

  // ---------- D: TP: приклад в плече ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = 0.1
    g.toggleCamera()
    for (let k = 0; k < 6; k++) g.update()
  })
  await sleep(700)
  const grip = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const anim = g.playerCharAnim
    const gun = anim.gun
    const sh = anim.shoulder
    if (!gun || !sh) return null
    const shW = sh.getWorldPosition(new V())
    const dirZ = gun.getWorldDirection(new V()) // +Z оружия — к прикладу
    const center = gun.getWorldPosition(new V())
    const butt = center.clone().addScaledVector(dirZ, anim.gunLen / 2)
    const pen = butt.clone().sub(shW).dot(dirZ)
    const rh = anim.hands.rHand.getWorldPosition(new V())
    const gripT = rh.clone().sub(butt).dot(dirZ.clone().negate())
    return { pen: +pen.toFixed(3), gripT: +gripT.toFixed(2), gunVis: gun.visible, L: anim.gunLen }
  })
  check('D1 приклад ЛЕЖИТ на плече (±6 см)', !!grip && Math.abs(grip.pen) < 0.06, `внедрение=${grip ? grip.pen : '—'} м`)
  check('D2 кисть на рукояти (0.15–0.6·L от приклада)', !!grip && grip.gripT > 0.15 && grip.gripT < 0.6,
    `t=${grip ? grip.gripT : '—'} L=${grip ? grip.L : '—'}`)
  await sleep(300)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_stand.jpg', quality: 85, type: 'jpeg' })

  // ---------- E: движения ----------
  await page.keyboard.down('Space')
  const jumpSeq = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (let k = 0; k < 20; k++) { g.update(); if (k % 4 === 0) out.push(g.playerCharAnim.current) }
    return out
  })
  await page.keyboard.up('Space')
  await sleep(250)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_jump.jpg', quality: 85, type: 'jpeg' })
  check('E1 ПРЫЖОК → клип jump', jumpSeq.includes('jump'), `посл=${jumpSeq.slice(0, 4).join(',')}`)
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 30; k++) g.update() })

  await page.keyboard.down('KeyA')
  const sL = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, side: +g._tpSideSm.toFixed(1) }
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_strafeL.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyA')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 24; k++) g.update() })
  check('E2 СТРАЙФ ВЛЕВО (A) → strafeL', sL.pose === 'strafeL', `поза=${sL.pose} side=${sL.side}`)

  await page.keyboard.down('KeyD')
  const sR = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, side: +g._tpSideSm.toFixed(1) }
  })
  await page.keyboard.up('KeyD')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 24; k++) g.update() })
  check('E3 СТРАЙФ ВПРАВО (D) → strafeR', sR.pose === 'strafeR', `поза=${sR.pose} side=${sR.side}`)

  await page.keyboard.down('KeyS')
  const backPose = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return { pose: g.playerCharAnim.current, fwd: +g._tpFwdSm.toFixed(1) }
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_back.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyS')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 24; k++) g.update() })
  check('E4 НАЗАД (S) → back (спина вперёд)', backPose.pose === 'back', `поза=${backPose.pose} fwd=${backPose.fwd}`)

  await page.keyboard.down('KeyC')
  const crouchPose = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 8; k++) g.update()
    return g.playerCharAnim.current
  })
  await sleep(500)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_crouch.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyC')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 20; k++) g.update() })
  check('E5 ПРИСЕД (C) → crouchIdle', crouchPose === 'crouchIdle', `поза=${crouchPose}`)

  await page.keyboard.press('KeyZ')
  const pronePose = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 8; k++) g.update()
    return g.playerCharAnim.current
  })
  await sleep(500)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_prone.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.press('KeyZ')
  await page.evaluate(() => { const g = window.__gameRef.current; for (let k = 0; k < 20; k++) g.update() })
  check('E6 ЛЁЖА (Z) → prone', pronePose === 'prone', `поза=${pronePose}`)

  await page.keyboard.down('KeyW')
  const run = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (let k = 0; k < 14; k++) g.update()
    return g.playerCharAnim.current
  })
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v84/v84_tp_run.jpg', quality: 85, type: 'jpeg' })
  await page.keyboard.up('KeyW')
  check('E7 БЕГ (W) → run (регресс нет)', run === 'run' || run === 'walk', `поза=${run}`)

  // ---------- F: производительность ----------
  const prof = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = 0.05
    for (let k = 0; k < 16; k++) g.update()
    const N = 30
    const times = []
    for (let k = 0; k < N; k++) {
      const t0 = performance.now()
      g.update()
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    const avg = times.reduce((s, v) => s + v, 0) / N
    return {
      avgMs: +avg.toFixed(1), minMs: +times[0].toFixed(1), maxMs: +times[N - 1].toFixed(1),
      calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles,
      renderScale: g.renderScale, fpsAvg: +g.fpsAvg.toFixed(1),
    }
  })
  check('F1 средний кадр ≤ 120 мс в software-рендере (было ~860 в v84_diag; '
    + 'на реальном GPU — кратный запас)',
    prof.avgMs <= 120, `avg=${prof.avgMs} мин/макс=${prof.minMs}/${prof.maxMs}`)
  check('F2 чередование теней: макс ≥ 1.5× мин (теневой кадр дороже)',
    prof.maxMs >= prof.minMs * 1.5, `${prof.minMs}→${prof.maxMs}`)
  log(`профиль: ${JSON.stringify(prof)}`)

  // канонический цензус (протокол v80/v82/v83)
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
  check('F3 паритет материалов: Lambert сотни, Standard ≤ 25', lam >= 600 && std <= 25, `L=${lam} S=${std}`)
  check('F4 поздний кадр: calls < 1600', census.calls < 1600, `calls=${census.calls}`)
  check('F5 ошибок JS нет', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ v84 LIVE: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}
main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
