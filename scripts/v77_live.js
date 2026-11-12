// v77_live.js — живой тест v77 «ВОЗВРАТ БОЯ»: регресс «прилипшего режима».
// СЦЕНАРИЙ ИГРОКА ДОСЛОВНО: «я сказал отдельный режим, а не замену
// старого — верни режим, где я файтился с ботами».
//  A. «▲ СВОБОДНЫЙ МИР» → остров без ботов/зоны (как и задумано)
//  B. ESC → пауза → «ПОКИНУТЬ МАТЧ» → главное меню
//  C. «▶ НАЧАТЬ МАТЧ» → КЛАССИЧЕСКИЙ БР: 30 бойцов (29 ботов),
//     самолёт (фаза plane, игрок в салоне), зона видима и ждёт
//     первого сужения — ДО ФИКСА здесь открывался снова «свободный
//     мир» (mode='free' прилипал в сторе после одного захода)
//  D. Прыжок из самолёта + земля: боты десантируются, HUD живых=30
//  E. Тумблер работает в обе стороны: снова меню → СВОБОДНЫЙ МИР
//  F. Паритет лёгкости не тронут: Lambert/Standard, draw calls,
//     страница без ошибок JS
const fs = require('fs')
const LOG = '/tmp/v77_live.log'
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

  // ---------- A: СВОБОДНЫЙ МИР ----------
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  const phaseA = await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase))
  check('A1 кнопка СВОБОДНЫЙ МИР → сразу фаза playing (без самолёта)', phaseA === 'playing', `phase=${phaseA}`)
  await sleep(1500)
  const free = await page.evaluate(() => {
    const g = window.__gameRef.current
    const st = g.hudState()
    return { freeMode: g.freeMode, bots: g.bots.bots.length, zoneLabel: st.zoneLabel, wall: g.zone.wallMesh.visible }
  })
  check('A2 свободный мир: freeMode=true, ботов 0, стены зоны скрыты',
    free.freeMode === true && free.bots === 0 && free.wall === false, `bots=${free.bots}`)
  check('A3 HUD зоны: СВОБОДНЫЙ МИР', free.zoneLabel === 'СВОБОДНЫЙ МИР', free.zoneLabel)

  // ---------- B: выход в меню тем же путём, что игрок ----------
  await page.keyboard.press('Escape')
  const paused = await waitFor(page, () => page.getByRole('button', { name: 'ПОКИНУТЬ МАТЧ' }).isVisible().catch(() => false), 20000)
  check('B1 ESC открывает паузу (кнопка ПОКИНУТЬ МАТЧ на экране)', !!paused)
  await page.getByRole('button', { name: 'ПОКИНУТЬ МАТЧ' }).click({ timeout: 20000 })
  const inMenu = await waitFor(page, () => page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).isVisible().catch(() => false), 20000)
  check('B2 ПОКИНУТЬ МАТЧ → главное меню (НАЧАТЬ МАТЧ виден)', !!inMenu)
  await sleep(800)

  // ---------- C: НАЧАТЬ МАТЧ → КЛАССИЧЕСКИЙ БР (ядро регресса) ----------
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  const phaseC = await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase))
  check('C1 НАЧАТЬ МАТЧ → фаза plane: самолёт летит (ДО ФИКСА было playing=свободный мир)',
    phaseC === 'plane', `phase=${phaseC}`)
  await sleep(2500)
  const br = await page.evaluate(() => {
    const g = window.__gameRef.current
    const st = g.hudState()
    let aliveBots = 0
    for (const b of g.bots.bots) if (b.alive) aliveBots++
    return {
      freeMode: g.freeMode,
      bots: g.bots.bots.length,
      aliveBots,
      playerState: g.player.state,
      wall: g.zone.wallMesh.visible,
      zoneState: g.zone.state,
      zoneLabel: st.zoneLabel,
      alive: st.alive,
    }
  })
  check('C2 freeMode=false — классика вернулась (прилипание «free» убито)',
    br.freeMode === false, `freeMode=${br.freeMode}`)
  check('C3 29 ботов в матче, все живы в салоне (HUD живых=30)',
    br.bots === 29 && br.aliveBots === 29 && br.alive === 30,
    `ботов=${br.bots} живых=${br.aliveBots} HUD alive=${br.alive}`)
  check('C4 игрок в салоне самолёта (state=plane)', br.playerState === 'plane', br.playerState)
  check('C5 зона видима и ждёт первого сужения (waiting)',
    br.wall === true && br.zoneState === 'waiting' && /Синяя зона/.test(br.zoneLabel),
    `${br.zoneState} · ${br.zoneLabel}`)

  // снимок: салон с ботами — «режим, где я файтился с ботами»
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v77_br_plane.jpg', quality: 72, type: 'jpeg' })

  // ---------- D: прыжок из самолёта → земля, бой живёт ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
  })
  const fell = await waitFor(page, () => page.evaluate(() => window.__gameRef.current?.player.state ?? ''))
  check('D1 прыжок из самолёта (F) работает: свободное падение',
    fell === 'freefall' || fell === 'parachute' || fell === 'ground', `state=${fell}`)
  // ускоренная посадка над посёлком — честная физика не ждёт:
  // ставим на землю рядом с точкой выхода
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const x = -120, z = 60
    g.player.pos.set(x, 2.2, z)
    g.player.setState('ground')
    g.player.yaw = 2.6; g.player.pitch = 0.03
    g.update()
  })
  await sleep(2000)
  const ground = await page.evaluate(() => {
    const g = window.__gameRef.current
    const st = g.hudState()
    let aliveBots = 0
    for (const b of g.bots.bots) if (b.alive) aliveBots++
    return { alive: st.alive, aliveBots, zoneLabel: st.zoneLabel, phase: g.phase }
  })
  check('D2 на земле: матч жив (playing), 30 бойцов, зона тикает в HUD',
    ground.alive === 30 && ground.aliveBots === 29 && /Синяя зона/.test(ground.zoneLabel) && ground.phase === 'playing',
    `alive=${ground.alive} bots=${ground.aliveBots} phase=${ground.phase} · ${ground.zoneLabel}`)
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v77_br_ground.jpg', quality: 72, type: 'jpeg' })

  // ---------- E: тумблер в обе стороны — свободный мир снова ----------
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'ПОКИНУТЬ МАТЧ' }).click({ timeout: 20000 })
  await waitFor(page, () => page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).isVisible().catch(() => false), 20000)
  await sleep(800)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  const phaseE = await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase))
  await sleep(1500)
  const free2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { freeMode: g.freeMode, bots: g.bots.bots.length, label: g.hudState().zoneLabel }
  })
  check('E1 после БР можно снова в СВОБОДНЫЙ МИР (режимы — два независимых входа)',
    free2.freeMode === true && free2.bots === 0 && free2.label === 'СВОБОДНЫЙ МИР',
    `freeMode=${free2.freeMode} bots=${free2.bots} · ${free2.label}`)
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v77_free_world.jpg', quality: 72, type: 'jpeg' })

  // ---------- F: паритет лёгкости не тронут ----------
  // методика v76: замер при yaw=2.2/pitch=0.05 — вызовы зависят от
  // ракурса (frustum culling: 871..2022 при разных yaw в свободном
  // мире, см. scripts/v77_yaw.js) — база v74/v76 мерилась в этом ракурсе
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
  check('F1 материалы: Lambert ~600-760, Standard ≤25 (v77 не добавлял PBR)',
    lam >= 600 && lam <= 760 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('F2 draw calls < 1200 (в ракурсе базовой методики v74/v76)',
    census.calls < 1200, `calls=${census.calls}`)
  check('F3 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
