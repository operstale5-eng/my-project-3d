// v61_live.js — живой тест v61 «ЗАРНИЦА» + «ПУСК» в браузере:
//  A. СТАРТ: страница/движок поднялись, 0 ошибок
//  B. ВЫШКА «ПРЫЖОК»: гарантированный РСП + пачка патронов в луте
//  C. РАКЕТА: выстрел в небо → звезда летит (свет/шлейф), падает,
//     горит маяком, ВЫЗЫВАЕТ транспортник №2 (квота списана)
//  D. ЯЩИК №2: выпадает из борта, спускается, ложится, вскрывается
//     F-ритуалом, содержимое рассыпается, бокс убран
//  E. КВОТА: вторая ракета маяком горит, но борт НЕ приходит (1/матч)
//  F. БРОНЯ ПУСКА: webglcontextlost → кадры пропускаются, RAF жив,
//     restored → рендер вернулся; resize 0×0 не ломает aspect
//  G. NaN-аудит + ФПС + финальные 0 ошибок
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('A1 СТАРТ: движок поднялся (фаза самолёта)', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')
  check('A2 СТАРТ: error.tsx/global-error.tsx скомпилировались (страница жива)', errs.length === 0, errs.slice(0, 2).join(' | '))

  // прыжок → парашют → «земля» (как в v60): старт у вышки в парке
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.pitch = -0.9
  })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(139, window.__terr(139, 522) + 0.1, 522) // газон под вышкой «ПРЫЖОК»
    p.pitch = 0; p.yaw = 0
    p.hp = 100
    g.debugSkipRender = true
  })

  // ============ B. ВЫШКА: фирменный лут гарантирован ============
  // (в лут-таблице military «ЗАРНИЦА» тоже встречается — потому проверяем
  // именно ГАРАНТИРОВАННЫЙ спот: предметы на плато боевой площадки, y>30)
  const tower = await page.evaluate(() => {
    const g = window.__gameRef.current
    const onPlat = e => e.mesh.position.y > 30 && Math.abs(e.mesh.position.x - 138.8) < 2.5 && Math.abs(e.mesh.position.z - 520.1) < 2.5
    return {
      w: g.loot.entities.filter(e => e.item.kind === 'weapon' && e.item.id === 'flare' && onPlat(e)).length,
      a: g.loot.entities.filter(e => e.item.kind === 'ammo' && e.item.id === 'flare' && e.mesh.position.y > 30 && Math.abs(e.mesh.position.x - 140) < 2.5 && Math.abs(e.mesh.position.z - 522.9) < 2.5).length,
    }
  })
  check('B1 ВЫШКА: РСП «ЗАРНИЦА» на боевой площадке', tower.w === 1, `${tower.w} шт на плато`)
  check('B2 ВЫШКА: пачка сигнальных 26,5 мм рядом', tower.a === 1, `${tower.a} шт на плато`)

  // ============ C. РАКЕТА ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    p.inv.slots[0] = { weaponId: 'flare', mag: 1, att: [] }
    p.inv.ammo.flare = 3
    p.switchSlot(0) // switchTimer 0.45 c — выстрел после паузы ниже
    p.pitch = 0.5 // ~29° вверх — ракета уйдёт на ~180 м и упадёт маяком
  })
  await sleep(700) // ждем таймер смены оружия
  const shot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.tryFire()
    return { flares: g.flares.length, state: p.state, slot: p.inv.slots[p.inv.activeSlot].weaponId }
  })
  check('C1 РАКЕТА: выстрел создал звезду', shot.flares === 1 && shot.slot === 'flare', `flares=${shot.flares}, slot=${shot.slot}`)
  const fly = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fl = g.flares[0]
    return fl ? { lit: fl.light.intensity, y: fl.mesh.position.y, vy: fl.vel.y } : null
  })
  check('C2 РАКЕТА: звезда летит вверх со светом', fly && fly.lit > 0 && fly.vy > 0, `y=${fly && Math.round(fly.y)}, vy=${fly && Math.round(fly.vy)}, light=${fly && Math.round(fly.lit)}`)

  // ждём падения: маяк + вызов борта (полёт ~7-9 c)
  let beacon = null
  for (let i = 0; i < 40; i++) {
    await sleep(500)
    await page.evaluate(() => { const g = window.__gameRef.current; if (g.player.hp < 100) g.player.hp = 100 })
    beacon = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fl = g.flares[0]
      return fl ? { burnT: fl.burnT, used: g.flareAirdropUsed, plane: !!g.airdrop2 } : null
    })
    if (beacon && beacon.burnT >= 0 && beacon.plane) break
  }
  check('C3 РАКЕТА: упала и горит маяком', beacon && beacon.burnT >= 0, `burnT=${beacon && beacon.burnT.toFixed(1)}`)
  check('C4 ВЫЗОВ: транспортник №2 вышел к сигналу', beacon && beacon.plane === true)
  check('C5 КВОТА: 1 вызов за матч — списана', beacon && beacon.used === true)

  // маяк дорабатывает и исчезает (10 с), борт летит до сброса (~11 с)
  const burnt = await page.evaluate(async () => {
    const g = window.__gameRef.current
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 500))
      if (g.flares.length === 0) return true
    }
    return false
  })
  check('C6 МАЯК: догорел и убран (без утечки сущности)', burnt)

  // ============ D. ЯЩИК №2: спуск → посадка → вскрытие ============
  let box = null
  for (let i = 0; i < 100; i++) {
    await sleep(700)
    await page.evaluate(() => { const g = window.__gameRef.current; if (g.player.hp < 100) g.player.hp = 100 })
    box = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.airdrop2box ? { landed: g.airdrop2box.landed, y: g.airdrop2box.pos.y, plane: !!g.airdrop2 } : null
    })
    if (box && box.landed) break
  }
  check('D1 ЯЩИК: выпал из борта и спустился на землю', box && box.landed === true, box ? `y=${Math.round(box.y)} м` : 'ящик не создан')
  const opened = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.airdrop2box
    if (!b) return { ok: false }
    const before = g.loot.entities.length
    g.player.pos.set(b.pos.x, window.__terr(b.pos.x, b.pos.z) + 0.1, b.pos.z)
    const label = g.interact()
    return { label, spawned: g.loot.entities.length - before, gone: g.airdrop2box === null }
  })
  check('D2 ЯЩИК: F-ритуал вскрывает («ВЫЗЫВНОЙ ЯЩИК ОТКРЫТ»)', opened.label === 'ВЫЗЫВНОЙ ЯЩИК ОТКРЫТ', `label=${opened.label}`)
  check('D3 ЯЩИК: содержимое рассыпалось лутом', opened.spawned > 0, `${opened.spawned} предметов`)
  check('D4 ЯЩИК: бокс убран из мира', opened.gone === true)
  const planeGone = await page.evaluate(() => window.__gameRef.current.airdrop2 === null)
  check('D5 БОРТ: транспортник №2 ушёл (поля вычищены)', planeGone === true)

  // ============ E. КВОТА: второй вызов не приходит ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    const s = p.inv.slots[0]
    s.mag = 1
    p.inv.ammo.flare = 3
    p.pitch = 0.4
  })
  await sleep(700)
  const shot2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.tryFire()
    return { flares: g.flares.length }
  })
  check('E1 КВОТА: вторая звезда выстреливается', shot2.flares >= 1)
  let second = null
  for (let i = 0; i < 40; i++) {
    await sleep(500)
    second = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fl = g.flares[0]
      return { landed: fl ? fl.burnT >= 0 : 'gone', plane: !!g.airdrop2, used: g.flareAirdropUsed }
    })
    if (second.landed === true || second.landed === 'gone') break
  }
  check('E2 КВОТА: маяк сгорел, но борт №2 НЕ пришёл', (second.landed === true || second.landed === 'gone') && second.plane === false && second.used === true)

  // ============ F. БРОНЯ ПУСКА ============
  const ctx = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const c = document.querySelector('canvas')
    const aspectBefore = g.camera.aspect
    // потеря контекста: кадры пропускаются, RAF жив
    c.dispatchEvent(new Event('webglcontextlost'))
    await new Promise(r => setTimeout(r, 1200))
    const lost = g.contextLost
    const phaseAlive = g.phase !== undefined // update() крутился без рендера
    // восстановление: флаг снят, aspect пересчитан
    c.dispatchEvent(new Event('webglcontextrestored'))
    await new Promise(r => setTimeout(r, 300))
    // окно 0×0 (стрим-превью/сворачивание): aspect не должен стать NaN/0.
    // дескриптор сохраняем — delete не восстановил бы геттер (живой тест
    // v61 это поймал: undefined <= 0 === false → aspect NaN)
    const dW = Object.getOwnPropertyDescriptor(window, 'innerWidth')
    Object.defineProperty(window, 'innerWidth', { value: 0, configurable: true })
    g.onResize()
    const aspectZero = g.camera.aspect
    if (dW) Object.defineProperty(window, 'innerWidth', dW)
    g.onResize()
    return {
      lost, phaseAlive, restored: !g.contextLost,
      aspectBefore, aspectZero, aspectAfter: g.camera.aspect,
      finite: Number.isFinite(g.camera.aspect),
    }
  })
  check('F1 CONTEXT-LOST: флаг встал, RAF не умер', ctx.lost === true && ctx.phaseAlive === true)
  check('F2 CONTEXT-RESTORED: флаг снят, рендер вернулся', ctx.restored === true)
  check('F3 RESIZE 0×0: aspect не NaN (камера цела)', ctx.aspectZero === ctx.aspectBefore && Number.isFinite(ctx.aspectZero), `aspect=${ctx.aspectZero.toFixed(3)}`)
  check('F4 RESIZE-возврат: размеры восстановились', Math.abs(ctx.aspectAfter - ctx.aspectBefore) < 1e-9, `${ctx.aspectAfter.toFixed(3)}`)

  // рендер после восстановления: кадры реально рисуются
  const render = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    const r = g.renderer
    await new Promise(res => setTimeout(res, 400))
    r.info.autoReset = false; r.info.reset()
    let frames = 0
    await new Promise(res => { const t = () => { frames++; if (frames >= 8) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
    const out = { calls: Math.round(r.info.render.calls / frames), fps: Math.round(g.fpsAvg) }
    r.info.autoReset = true
    g.debugSkipRender = true
    return out
  })
  check('F5 РЕНДЕР: после восстановления кадры идут', render.calls > 50, `${render.calls} вызовов/кадр`)
  check('F6 ФПС: броня не просадила плавность (≥ 20)', render.fps >= 20, `fpsAvg=${render.fps}`)

  // ============ G. NaN-аудит + ошибки ============
  const nan = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    return Number.isFinite(p.pos.x) && Number.isFinite(p.pos.y) && Number.isFinite(p.pos.z)
      && Number.isFinite(g.camera.aspect) && Number.isFinite(p.hp)
  })
  check('G1 NaN-аудит: позиция/камера/HP чисты', nan === true)
  check('G2 ОШИБКИ: 0 необработанных за весь матч', errs.length === 0, errs.slice(0, 3).join(' | '))

  console.log(`\n=== v61_live: ${pass}/${pass + fail} ===`)
  await browser.close()
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
