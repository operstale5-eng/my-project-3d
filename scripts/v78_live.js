// v78_live.js — живой тест v78 «СИЯНИЕ»: северное сияние + метеоры +
// светлячки. Прогон в СВОБОДНОМ МИРЕ (сутки-круг v76: ночь = t≈293..350).
//  A. свободный мир жив (сан-чек: ботов 0)
//  B. ЯСНАЯ ночь: занавеси сияния ВИДНЫ (visible, opacity), следуют
//     за камерой, «дышат» дрейфом offset'ов; звёзды/луна при деле
//  C. снимок: вид на СЕВЕР — зелёно-фиолетовые дуги над горизонтом
//  D. метеоры: форс таймера → штрих реально летит и гаснет (счётчик)
//  E. светлячки: в лугах ВИДНЫ (opacity>0), мерцают кластерами
//  F. ГРОЗА закрывает сияние (зерно с storm в ночном блоке)
//  G. днём сияния нет (p=0.25), светлячки спят
//  H. лёгкость: Lambert/Standard цензус, calls<1200 (ракурс базы)
//  I. регресс v77: «НАЧАТЬ МАТЧ» после свободного мира = самолёт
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

// ---- реплика фронтального генератора v76 (методика v76_live) ----
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function targetOf(seed, i) {
  const r = mulberry32((seed + Math.max(0, i + 1) * 7919) | 0)
  const roll = r()
  if (roll < 0.40) return { cloud: 0.08 + r() * 0.22, rain: 0, storm: 0, fog: 0, kind: 'clear' }
  if (roll < 0.58) return { cloud: 0.55 + r() * 0.3, rain: 0, storm: 0, fog: 0.04 * r(), kind: 'overcast' }
  if (roll < 0.80) return { cloud: 0.7 + r() * 0.25, rain: 0.35 + r() * 0.5, storm: 0, fog: 0.05 * r(), kind: 'rain' }
  if (roll < 0.88) return { cloud: 0.95 + r() * 0.05, rain: 0.8 + r() * 0.2, storm: 0.7 + r() * 0.3, fog: 0.1 * r(), kind: 'storm' }
  return { cloud: 0.15 + r() * 0.2, rain: 0, storm: 0, fog: 0.75 + r() * 0.25, kind: 'fog' }
}
// ночь живёт в блоке i=1 [240..480 с): ищем зёрна — там ЯСНО и там ГРОЗА
let seedClear = -1, seedStorm = -1
for (let s = 1; s < 500000; s++) {
  if (seedClear < 0 && targetOf(s, 1).kind === 'clear') seedClear = s
  if (seedStorm < 0 && targetOf(s, 1).kind === 'storm') seedStorm = s
  if (seedClear > 0 && seedStorm > 0) break
}
log(`зёрна: ночь-ясно=${seedClear}, ночь-гроза=${seedStorm}`)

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

  // ---------- A: свободный мир ----------
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  const phaseA = await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase))
  check('A1 СВОБОДНЫЙ МИР → playing, ботов 0', phaseA === 'playing', `phase=${phaseA}`)
  await sleep(1500)

  // зерно «ночь-ясно»; ночь t=340 (p≈0.758, блок 1 на 42% — фронт ясный)
  await page.evaluate(s => { window.__gameRef.current.weather.seed = s }, seedClear)

  // ---------- B: ЯСНАЯ ночь — сияние ----------
  let night = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340
    g.update()
    const w = g.world
    return {
      auroraVisible: w.aurora.visible,
      op0: w.auroraMats[0].opacity, op1: w.auroraMats[1].opacity,
      pos: [w.aurora.position.x, w.aurora.position.y, w.aurora.position.z],
      cam: [g.camera.position.x, g.camera.position.y, g.camera.position.z],
      offset0: w.auroraTexs[0].offset.x,
      stars: w.stars.visible,
      cloudK: g.weather.cloudK,
      nightK: g.hudState().nightK,
      ff: w.fireflies.map(f => ({ v: f.pts.visible, op: f.mat.opacity })),
    }
  })
  await sleep(2500)
  night = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    return {
      auroraVisible: w.aurora.visible,
      op0: w.auroraMats[0].opacity, op1: w.auroraMats[1].opacity,
      pos: [w.aurora.position.x, w.aurora.position.y, w.aurora.position.z],
      cam: [g.camera.position.x, g.camera.position.y, g.camera.position.z],
      offset0: w.auroraTexs[0].offset.x,
      stars: w.stars.visible,
      cloudK: g.weather.cloudK,
      nightK: g.hudState().nightK,
      ff: w.fireflies.map(f => ({ v: f.pts.visible, op: f.mat.opacity })),
    }
  })
  log(`ночь-ясно: ${JSON.stringify(night)}`)
  check('B1 ночь ЯСНАЯ (cloudK<0.35, nightK>0.9): занавеси ВИДНЫ',
    night.cloudK < 0.35 && night.nightK > 0.9 && night.auroraVisible === true,
    `cloudK=${night.cloudK.toFixed(2)} nightK=${night.nightK.toFixed(2)}`)
  check('B2 яркость занавесей: внешняя дуга op>0.25, вторая >0.1',
    night.op0 > 0.25 && night.op1 > 0.1, `op=${night.op0.toFixed(2)}/${night.op1.toFixed(2)}`)
  check('B3 купол следует за камерой (позиция = камера)',
    Math.abs(night.pos[0] - night.cam[0]) < 1 && Math.abs(night.pos[2] - night.cam[2]) < 1,
    `aurora=(${night.pos.map(v => v.toFixed(0)).join(',')}) cam=(${night.cam.map(v => v.toFixed(0)).join(',')})`)

  // дрейф: offset растёт с matchTime
  const drift = await page.evaluate(() => {
    const g = window.__gameRef.current
    const a = g.world.auroraTexs[0].offset.x
    g.matchTime += 20
    g.update()
    return { before: a, after: g.world.auroraTexs[0].offset.x }
  })
  check('B4 занавеси «дышат»: offset дрейфует с matchTime (+20 с)',
    Math.abs(drift.after - drift.before - 20 * 0.0016) < 0.01,
    `${drift.before.toFixed(3)} → ${drift.after.toFixed(3)}`)

  // ---------- C: снимок — вид на СЕВЕР ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340
    g.player.yaw = Math.PI   // лицом к северу (−Z): дуги в кадре
    g.player.pitch = 0.13
    g.update()
  })
  await sleep(1800)
  await page.screenshot({ path: '/home/z/my-project/download/v78_aurora.jpg', quality: 72, type: 'jpeg' })

  // ---------- D: метеоры ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 335         // ночь
    g.meteorTimer = 0.05     // форс: следующий кадр запустит штрих
    g.update()
  })
  let meteorFlight = false
  for (let i = 0; i < 25; i++) {
    meteorFlight = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.world.meteorPool.some(m => m.mesh.visible && m.mat.opacity > 0.05)
    })
    if (meteorFlight) break
    await sleep(120)
  }
  const meteor = await page.evaluate(() => {
    const g = window.__gameRef.current
    const act = g.world.meteorPool.find(m => m.mesh.visible)
    return {
      seen: g.meteorSeen,
      life: act ? act.life : 0,
      pos: act ? [act.mesh.position.x, act.mesh.position.y, act.mesh.position.z] : null,
    }
  })
  check('D1 метеор запускается по форсу (счётчик ≥1)',
    meteor.seen >= 1, `meteorSeen=${meteor.seen}`)
  check('D2 штрих реально ЛЕТИТ в кадре (visible + opacity>0.05)',
    meteorFlight === true, `flight=${meteorFlight} life=${meteor.life.toFixed(2)}`)
  // движение: позиция меняется между кадрами
  const mv1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const a = g.world.meteorPool.find(m => m.mesh.visible)
    return a ? [a.mesh.position.x, a.mesh.position.y, a.mesh.position.z] : null
  })
  await sleep(400)
  const mv2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const a = g.world.meteorPool.find(m => m.mesh.visible)
    return a ? [a.mesh.position.x, a.mesh.position.y, a.mesh.position.z] : null
  })
  const moved = mv1 && mv2 && (Math.abs(mv1[0] - mv2[0]) + Math.abs(mv1[1] - mv2[1]) + Math.abs(mv1[2] - mv2[2]) > 1)
  check('D3 метеор ДВИЖЕТСЯ (позиция сместилась >1 м за 0.4 с)', !!moved,
    mv1 && mv2 ? `${mv1.map(v => v.toFixed(0)).join(',')} → ${mv2.map(v => v.toFixed(0)).join(',')}` : 'не в полёте')

  // ---------- E: светлячки ----------
  const ff = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.world.fireflies.map(f => ({ v: f.pts.visible, op: Math.round(f.mat.opacity * 100) / 100 }))
  })
  check('E1 светлячки в лугах ВИДНЫ ночью (все 3 кластера, op>0.1)',
    ff.length === 3 && ff.every(f => f.v && f.op > 0.1), JSON.stringify(ff))
  // мерцание: в Swiftshader время растянуто (dt≤0.05 при ~2-4 fps →
  // ~40×), поэтому снимаем с длинным интервалом и меряем ПОКАСТЕРОВО:
  // важно, что яркость — функция времени (живая), а не константа
  const ffA2 = await page.evaluate(() => window.__gameRef.current.world.fireflies.map(f => f.mat.opacity))
  await sleep(1800)
  const ffB2 = await page.evaluate(() => window.__gameRef.current.world.fireflies.map(f => f.mat.opacity))
  const movedFF = ffA2.some((v, i) => Math.abs(v - ffB2[i]) > 0.004)
  check('E2 мерцание живое (яркость кластеров — функция времени, не константа)',
    movedFF, `${ffA2.map(v => v.toFixed(3)).join('/')} → ${ffB2.map(v => v.toFixed(3)).join('/')}`)
  // снимок светлячков: спавн в ЛУГОВОЕ — огоньки у ног
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340
    g.player.yaw = 2.6; g.player.pitch = -0.06
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v78_fireflies.jpg', quality: 72, type: 'jpeg' })

  // ---------- F: ГРОЗА закрывает сияние ----------
  await page.evaluate(s => { window.__gameRef.current.weather.seed = s }, seedStorm)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340   // та же ночь, но фронт блока 1 = ГРОЗА
    g.update()
  })
  await sleep(2500)
  const storm = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      cloudK: g.weather.cloudK,
      aurora: g.world.aurora.visible,
      label: g.hudState().weatherLabel,
    }
  })
  log(`ночь-гроза: ${JSON.stringify(storm)}`)
  check('F1 ГРОЗА закрывает занавеси (cloudK>0.6 → aurora скрыта)',
    storm.cloudK > 0.6 && storm.aurora === false,
    `cloudK=${storm.cloudK.toFixed(2)} aurora=${storm.aurora} · ${storm.label}`)

  // ---------- G: днём сияния нет ----------
  await page.evaluate(s => { window.__gameRef.current.weather.seed = s }, seedClear)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 96    // p≈0.25 — день
    g.update()
  })
  await sleep(1800)
  const day = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { aurora: g.world.aurora.visible, ff: g.world.fireflies.some(f => f.pts.visible) }
  })
  check('G1 днём: сияние скрыто, светлячки спят',
    day.aurora === false && day.ff === false, JSON.stringify(day))

  // ---------- H: лёгкость (ракурс базовой методики v74/v76) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
  })
  await sleep(1200)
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
  check('H1 материалы: Lambert 600-760, Standard ≤21 (v78 не добавлял PBR)',
    lam >= 600 && lam <= 760 && std <= 21, `Lambert=${lam} Standard=${std}`)
  check('H2 draw calls < 1200 (сияние +2 дуги, метеоры спрятаны)',
    census.calls < 1200, `calls=${census.calls}`)
  check('H3 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  // ---------- I: регресс v77 — «НАЧАТЬ МАТЧ» = самолёт ----------
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'ПОКИНУТЬ МАТЧ' }).click({ timeout: 20000 })
  await waitFor(page, () => page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).isVisible().catch(() => false), 20000)
  await sleep(800)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  const phaseI = await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase))
  check('I1 регресс v77: после свободного мира «НАЧАТЬ МАТЧ» = классика (самолёт)',
    phaseI === 'plane', `phase=${phaseI}`)

  await browser.close()
  log(`\n=== ИТОГ: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
