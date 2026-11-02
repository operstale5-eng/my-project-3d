// ============================================================
// v18 АУДИТ: исправленные + углублённые живые проверки.
// Фиксы прошлого аудита: бочки (destroyed, не exploded), боты
// (состояния freefall/parachute, не «не ground»), лут на уровне
// земли, дверь по doorSide (не «южная стена наугад»), аирдроп
// (окно 45 с). Новые проверки: пуля→бочка, перезапуск матча
// (утечки), лестницы в 3 типах домов, финальные фазы зоны.
// Запуск: bun scripts/v18_audit.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()

  let game = null
  for (let i = 0; i < 120; i++) {
    game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await sleep(500)
  }
  if (!game) throw new Error('игра не создалась')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  let landed = false
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') { landed = true; break }
    await sleep(300)
  }
  check('десант: прыжок → парашют → приземление', landed)

  await page.evaluate(() => {
    window.__tp = (x, y, z) => {
      const pl = window.__gameRef.current.player
      pl.pos.set(x, y, z); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    }
    // позиция двери здания (doorSide: 0=север 1=восток 2=юг 3=запад)
    window.__doorPos = b => {
      const dx = [0, b.w / 2, 0, -b.w / 2][b.doorSide]
      const dz = [-b.d / 2, 0, b.d / 2, 0][b.doorSide]
      return { x: b.cx + dx, z: b.cz + dz }
    }
    // «бессмертие» для тестов: боты сходятся на выстрелы и убивают
    // игрока посреди теста → phase=over → физика замирает. Глушим
    // ОБА канала урона (takeDamage + zoneDamage); перед тестом
    // перезапуска просто вызываем endMatch напрямую
    window.__noDamage = () => {
      const p = window.__gameRef?.current?.player
      if (p) { p.takeDamage = () => 0; p.zoneDamage = () => {} }
    }
    window.__noDamage()
  })

  // ============================================================
  // ТЕСТ 1: ОРУЖИЕ — подбор лута на уровне земли (реальный путь)
  // ============================================================
  {
    // ждём первого бота на земле (высадка идёт ~2 мин, но первые
    // приземляются быстро — otherwise нет законной цели)
    let hasGroundBot = false
    for (let i = 0; i < 60; i++) {
      hasGroundBot = await page.evaluate(() =>
        window.__gameRef.current.bots.bots.some(b =>
          b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)))
      if (hasGroundBot) break
      await sleep(2000)
    }
    check('боты: первый бот на земле (цель для теста)', hasGroundBot)

    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const t = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
      const gy = 22.5 // высота площадки ЦЕНТРАЛЬНОГО по старым тестам
      window.__tp(t.x + 6, gy, t.z + 6)
      const pl = g.player
      // лут прямо ПОД ногами на уровне земли
      g.loot.spawn({ kind: 'weapon', id: 'akm', amount: 0 }, pl.pos.x + 1.2, gy, pl.pos.z, 'mid')
      g.loot.spawn({ kind: 'ammo', id: '762', amount: 120 }, pl.pos.x + 1.2, gy, pl.pos.z + 0.8, 'mid')
      const label = g.interact()
      return { label, w: pl.activeWeapon().id, mag: pl.ammoInMag, y: pl.pos.y }
    })
    check('оружие: АКМ подобран с земли', r.w === 'akm', `id=${r.w}, mag=${r.mag}, label=${r.label}, y=${r.y.toFixed(1)}`)

    // стрельба в бота: чистый полигон — ВПП аэродрома «Берёза»
    // (в центре города луч перехватывают здания/фонтан). Инвариант —
    // счётчик попаданий игрока
    const fire = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      window.__noDamage()
      // ВПП: северная половина полосы — чисто (южную занимает Ан-2)
      pl.pos.set(655, 12.1, -40); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
      pl.pitch = 0
      pl.yaw = 0 // взгляд: (−sin0,·,−cos0) = (0,0,−1) — на север
      pl.fireCooldown = 0
      const bot = g.bots.bots.find(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!bot) return { ok: false, why: 'нет ботов на земле', name: '' }
      bot.pos.set(655, 12, -55) // 15 м: разброс от бедра ±0.3 м < r тела
      bot.mesh.position.copy(bot.pos)
      // целимся В ГРУДЬ (центр сферы тела +1.1) и бьём очередью —
      // одиночный выстрел с 50 м от бедра это ±1 м разброс (50/50)
      const hpB = bot.hp, magB = pl.ammoInMag, hitsB = pl.stats.shotsHit
      let fired = 0
      for (let i = 0; i < 6 && !pl.stats.shotsHit; i++) {
        pl.pitch = -Math.atan2(pl.eyePos().y - (bot.pos.y + 1.1), 15)
        pl.yaw = 0
        pl.fireCooldown = 0
        if (pl.tryFire()) fired++
      }
      return { fired: fired > 0, shots: fired, hpB, magB, hitsB, name: bot.name }
    })
    await sleep(400)
    const fireAfter = await page.evaluate(name => {
      const g = window.__gameRef.current
      const bot = g.bots.bots.find(b => b.name === name)
      return { hp: bot.hp, mag: g.player.ammoInMag, hits: g.player.stats.shotsHit, dmg: g.player.stats.damage }
    }, fire.name)
    check('оружие: выстрел снимает патрон', fire.fired === true && fireAfter.mag < fire.magB,
      `fired=${fire.fired}×${fire.shots ?? 1}, mag ${fire.magB}→${fireAfter.mag}`)
    check('оружие: пуля игрока попадает (shotsHit/damage растут)',
      fireAfter.hits > fire.hitsB || fireAfter.hp < fire.hpB,
      `hits ${fire.hitsB}→${fireAfter.hits}, dmg=${(fireAfter.dmg ?? 0).toFixed(0)}, бот ${fire.name} hp ${fire.hpB?.toFixed(0)}→${fireAfter.hp.toFixed(0)}`)

    // перезарядка: полная длительность АК-М (~2.4 с), ждём 3 с
    const rel = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.slots[pl.inv.activeSlot].mag = 5
      pl.inv.ammo['762'] = 60
      const ok = pl.tryReload()
      return { ok, timer: pl.reloadTimer }
    })
    check('оружие: перезарядка стартует', rel.ok === true && rel.timer > 0, `timer=${rel.timer?.toFixed(2)}`)
    await sleep(3000)
    const magNow = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.fireCooldown = 0
      return pl.ammoInMag
    })
    check('оружие: перезарядка пополняет магазин', magNow > 5, `mag=${magNow}`)
  }

  // ============================================================
  // ТЕСТ 2: ДВЕРИ — телепорт к РЕАЛЬНОЙ двери (по doorSide)
  // ============================================================
  {
    // телепорт СНАРУЖИ у проёма, высота оседает гравитацией (y0 двери
    // может отличаться от «22.5» площадки города), затем interact
    const dr = await page.evaluate(() => {
      const g = window.__gameRef.current
      const t = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
      const house = t.buildings.find(b => b.type === 'house' || b.type === 'twostory')
      const dp = window.__doorPos(house)
      const outX = dp.x + (dp.x > house.cx ? 1.4 : dp.x < house.cx ? -1.4 : 0)
      const outZ = dp.z + (dp.z > house.cz ? 1.4 : dp.z < house.cz ? -1.4 : 0)
      window.__tp(outX, 30, outZ) // сверху — упадёт на землю у стены
      window.__doorInfo = { type: house.type, side: house.doorSide }
      return { type: house.type, side: house.doorSide }
    })
    await sleep(700) // падение с 30 м ~1.2 с — даём осесть
    await sleep(800)
    const drRes = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { label: g.interact(), y: g.player.pos.y.toFixed(1) }
    })
    check('двери: interact у проёма находит дверь', /ДВЕРЬ/.test(drRes.label ?? ''),
      `label=${drRes.label} (${dr.type}, side=${dr.side}, y=${drRes.y})`)

    // закрыть обратно
    await page.evaluate(() => window.__gameRef.current.interact())
  }

  // ============================================================
  // ТЕСТ 3: ПУЛЯ → БОЧКА (реальный путь, не damage())
  // ============================================================
  {
    //_gas-станция может перекрыть линию огня — стреляем с 4 сторон
    // света до детонации (до 3 бочек)
    const shot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      window.__noDamage()
      const whole = g.barrels.barrels.filter(b => !b.destroyed).slice(0, 3)
      let fired = 0, detonated = false, bx = 0, bz = 0
      outer:
      for (const b of whole) {
        bx = b.x; bz = b.z
        for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          const px = b.x + Math.sin(ang) * 10
          const pz = b.z + Math.cos(ang) * 10
          pl.pos.set(px, b.y + 1, pz); pl.setState('ground'); pl.grounded = true
          pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
          pl.reloadTimer = 0; pl.switchTimer = 0; pl.healTimer = 0
          const eyeY = pl.eyePos().y
          const dh = Math.hypot(b.x - px, b.z - pz)
          const yaw = Math.atan2(-(b.x - px), -(b.z - pz))
          const pitch = Math.atan2(b.y + 0.6 - eyeY, dh)
          for (let i = 0; i < 3; i++) {
            pl.yaw = yaw; pl.pitch = pitch; pl.fireCooldown = 0
            if (pl.tryFire()) fired++
            if (b.destroyed) { detonated = true; break outer }
          }
        }
      }
      return { fired, detonated, bx, bz }
    })
    await sleep(1200)
    const boom = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        destroyed: g.barrels.barrels.filter(b => b.destroyed).length,
        total: g.barrels.barrels.length,
      }
    })
    check('пуля: бочка детонирует от выстрела', boom.destroyed >= 1,
      `выстрелов=${shot.fired}, взорвано ${boom.destroyed}/${boom.total}`)
  }

  // ============================================================
  // ТЕСТ 4: ЛЕСТНИЦЫ — 3 разных здания (дом, 2-этаж, таунхаус)
  // ============================================================
  {
    // baseY здания — по лутспоту 1 этажа внутри него; телепорт ПОВЕРХ
    // 1-й ступени (не внутрь геометрии — иначе игрок «врос» и не идёт)
    const spot = await page.evaluate(() => {
      const g = window.__gameRef.current
      for (const t of g.world.towns) {
        const b = t.buildings.find(b => b.type === 'twostory')
        if (!b) continue
        const inner = g.world.lootSpots.filter(s =>
          Math.abs(s.x - b.cx) < b.w / 2 && Math.abs(s.z - b.cz) < b.d / 2)
        if (inner.length) {
          const ground = inner.reduce((a, s) => (s.y < a.y ? s : a))
          return { tn: t.name, stairX: b.cx - b.w / 2 + 0.7, stairZ: b.cz + b.d / 2 - 0.5, baseY: ground.y - 0.4 }
        }
      }
      return null
    })
    if (!spot) { check('лестницы: 2-этажка нашлась', false, 'нет twostory с лутом') }
    else {
      await page.evaluate(spot => {
        const g = window.__gameRef.current
        // +0.6 над ступенью 1: приземляемся ПОВЕРХ геометрии,
        // не внутрь (вросший игрок не двигается)
        window.__tp(spot.stairX, spot.baseY + 0.6, spot.stairZ - 0.25)
        const pl = g.player
        pl.yaw = 0; pl.pitch = 0 // yaw=0 = СЕВЕР (lookDir = (−sin,·,−cos))
        pl.keys['KeyW'] = true
      }, spot)
      await sleep(400)
      await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        window.__noDamage()
        pl.keys['KeyW'] = false; pl.keys['KeyW'] = true
      })
      await sleep(8000)
      const res = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        pl.keys['KeyW'] = false
        return { y: pl.pos.y, state: pl.state, x: pl.pos.x, z: pl.pos.z }
      })
      await sleep(1200)
      const res2 = await page.evaluate(() => window.__gameRef.current.player.pos.y)
      check(`лестницы: 2-этаж в ${spot.tn} — подъём на плиту`,
        res.y > spot.baseY + 2.6 && Math.abs(res2 - res.y) < 0.6,
        `baseY=${spot.baseY.toFixed(1)}, y=${res.y.toFixed(2)}→${res2.toFixed(2)}`)
    }
    // дом: вход ЧЕРЕЗ ДВЕРЬ (подходим со стороны проёма)
    const houseSpot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const t = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
      const b = t.buildings.find(b => b.type === 'house')
      return { cx: b.cx, cz: b.cz, d: b.d, w: b.w, side: b.doorSide }
    })
    await page.evaluate(houseSpot => {
      const g = window.__gameRef.current
      const dp = window.__doorPos({ ...houseSpot, doorSide: houseSpot.side })
      const outX = dp.x + (dp.x > houseSpot.cx ? 1.6 : dp.x < houseSpot.cx ? -1.6 : 0)
      const outZ = dp.z + (dp.z > houseSpot.cz ? 1.6 : dp.z < houseSpot.cz ? -1.6 : 0)
      window.__tp(outX, 30, outZ)
      window.__houseDoor = { outX, outZ, cx: houseSpot.cx, cz: houseSpot.cz }
    }, houseSpot)
    await sleep(700)
    await sleep(900)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.interact() // открыть дверь
      const { outX, outZ, cx, cz } = window.__houseDoor
      const pl = g.player
      pl.yaw = Math.atan2(-(cx - outX), -(cz - outZ)) // лицом к центру дома
      pl.pitch = 0
      pl.keys['KeyW'] = true
    })
    await sleep(4500)
    const inHouse = await page.evaluate(houseSpot => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.keys['KeyW'] = false
      const inside = Math.hypot(pl.pos.x - houseSpot.cx, pl.pos.z - houseSpot.cz) < houseSpot.w * 0.6
      return { y: pl.pos.y.toFixed(1), inside }
    }, houseSpot)
    check('двери/дом: вход через проём внутрь', inHouse.inside, `y=${inHouse.y}`)
  }

  // ============================================================
  // ТЕСТ 5: БОТЫ — в воздухе только legitimately падающие
  // ============================================================
  {
    // ждём завершения высадки (самолёт ~2 мин)
    let air = -1, t = -1
    for (let i = 0; i < 30; i++) {
      const r = await page.evaluate(() => {
        const g = window.__gameRef.current
        return {
          air: g.bots.bots.filter(b => b.alive && (b.state === 'freefall' || b.state === 'parachute')).length,
          t: g.matchTime,
        }
      })
      air = r.air; t = r.t
      if (air === 0) break
      await sleep(2000)
    }
    check('боты: высадка завершена (freefall/parachute = 0)', air === 0, `в воздухе ${air}, t=${t.toFixed(0)} с`)
  }

  // ============================================================
  // ТЕСТ 6: АИРДРОП — транспортник (v18) вылетает, ящик сбрасывается
  // с его высоты (~240 м) и приземляется (окно 45 с)
  // ============================================================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.zone.phaseIndex = Math.max(g.zone.phaseIndex, 2)
    })
    await sleep(2000)
    const has = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { plane: !!g.cargoPlane, ad: !!g.airdrop }
    })
    check('аирдроп: транспортник вылетел на фазе 2', has.plane, `crate=${has.ad}`)
    let dropped = false
    for (let i = 0; i < 18; i++) {
      const d = await page.evaluate(() => !!window.__gameRef.current.airdrop)
      if (d) { dropped = true; break }
      await sleep(1000)
    }
    check('аирдроп: ящик сброшен с транспортника (≤ 18 с)', dropped)
    let landedAd = false
    for (let i = 0; i < 45; i++) {
      const l = await page.evaluate(() => window.__gameRef.current.airdrop?.landed ?? false)
      if (l) { landedAd = true; break }
      await sleep(1000)
    }
    check('аирдроп: приземлился (окно 45 с)', landedAd)
  }

  // ============================================================
  // ТЕСТ 7: ПЕРЕЗАПУСК МАТЧА — утечки GPU-памяти
  // ============================================================
  {
    // завершаем матч напрямую (endMatch) → экран итога → лобби →
    // новый матч; сверяем GPU-память до/после
    const info1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.endMatch(false)
      return { mem: g.renderer.info.memory, prog: g.renderer.info.programs.length }
    })
    await sleep(2500)
    const back = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'))
      const exit = btns.find(b => /В ЛОББИ|В МЕНЮ|ГЛАВНОЕ МЕНЮ/i.test(b.textContent ?? ''))
      if (exit) exit.click()
      return { found: !!exit }
    })
    await sleep(1500)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 10000 }).catch(() => {})
    let g2 = null
    for (let i = 0; i < 40; i++) {
      g2 = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
      if (g2) break
      await sleep(500)
    }
    check('перезапуск: новый матч создался', !!g2, back.found ? 'через кнопку меню' : 'прямой клик')
    if (g2) {
      const info2 = await page.evaluate(() => {
        const g = window.__gameRef.current
        return { mem: g.renderer.info.memory, prog: g.renderer.info.programs.length }
      })
      const dGeo = info2.mem.geometries - info1.mem.geometries
      const dTex = info2.mem.textures - info1.mem.textures
      check('перезапуск: геометрии не текут (|Δ| ≤ 40)', Math.abs(dGeo) <= 40, `Δгеом=${dGeo}`)
      check('перезапуск: текстуры не текут (|Δ| ≤ 15)', Math.abs(dTex) <= 15, `Δтекст=${dTex}`)
    }
  }

  // ============================================================
  // ТЕСТ 8: РЕНДЕР-КАДР БЕЗ ОШИБОК (отрисовка включена)
  // ============================================================
  {
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
    await sleep(2500)
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    check('рендер: кадр не падает (без pageerror)', pageErrors.length === 0,
      pageErrors.length ? pageErrors[0] : 'чисто')
  }

  const fails = results.filter(r => !r.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} пройдено ===`)
  if (fails.length) {
    console.log('ПРОВАЛЫ:')
    for (const f of fails) console.log(`  ✗ ${f.name}`)
  }
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
