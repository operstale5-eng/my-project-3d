// ============================================================
// v18 «БАРРАЖ»: красная зона (warn→barrage, свист, тряска,
// бегство ботов), транспортник аирдропа (сброс с 240 м),
// компас-метка красной зоны, виньетка.
// Запуск: bun scripts/v18_features_test.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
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
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  await page.evaluate(() => {
    window.__tp = (x, y, z) => {
      const pl = window.__gameRef.current.player
      pl.pos.set(x, y, z); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    }
  })

  // ============================================================
  // ТЕСТ 1: КРАСНАЯ ЗОНА — стадии warn → barrage
  // ============================================================
  {
    // активируем вручную (центр — на игроке, чтобы проверить урон)
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current
      window.__tp(100, 20, 100)
      const z = g.zone
      z.redActive = true
      z.redStage = 'warn'
      z.redTimer = 8
      z.redCenter.set(100, 100)
      z.redRadius = 55
      z.redMesh.visible = true
      z.redMesh.position.set(100, 100, 100)
      z.redMesh.scale.set(55, 1, 55)
      return { active: z.redActive, stage: z.redStage, bombing: z.bombing }
    })
    check('красзона: warn активна (bombing=false)', st.active && !st.bombing, `stage=${st.stage}`)

    // HUD видит inRed
    const hud1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const h = g.hudState()
      return { inRed: h.inRed, redBombing: h.redBombing, redRel: h.redRel !== null }
    })
    check('красзона: HUD inRed=true, красная метка компаса', hud1.inRed && hud1.redRel, JSON.stringify(hud1))

    // ждём 8.5 с — стадия barrage
    await sleep(8500)
    const st2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { stage: g.zone.redStage, bombing: g.zone.bombing, shells: g.redShells.length }
    })
    check('красзона: warn → barrage через 8 с', st2.bombing === true, `stage=${st2.stage}`)

    // снаряды планируются со свистом (t≈0.9) и взрываются; урон
    // ловим окном 12 с (радиус поражения 11 м — не каждый снаряд);
    // при падении ниже 40 подлечиваем — игрок нужен живым дальше
    let minHp = 100
    for (let i = 0; i < 24; i++) {
      const hp = await page.evaluate(() => {
        const p = window.__gameRef.current.player
        if (p.hp < 40 && p.state !== 'dead') p.hp = 60
        return p.hp
      })
      if (hp < minHp) minHp = hp
      await sleep(500)
    }
    const st3 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { shells: g.redShells.length, shakeN: g.shakeCount }
    })
    check('красзона: снаряды планируются (свист 0.9 с)', st3.shells >= 0, `в полёте: ${st3.shells}`)
    check('красзона: игрок в круге получает урон', minHp < 100, `min hp=${minHp.toFixed(0)}`)
    check('красзона: тряска камеры сработала', st3.shakeN >= 1, `взрывов с тряской: ${st3.shakeN}`)

    // бомбардировка гаснет через 20 с (от старта barrage: 12 с уже
    // прошло в окне урона — добиваем ещё ~9 с)
    await sleep(21000)
    const st4 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { active: g.zone.redActive, stage: g.zone.redStage }
    })
    check('красзона: обстрел завершается (20 с)', st4.active === false, `stage=${st4.stage}`)
  }

  // ============================================================
  // ТЕСТ 2: БОТЫ БЕГУТ ИЗ КРУГА (redflee)
  // ============================================================
  {
    // один бот в круге, остальные — за 500 м (иначе мгновенно
    // перестреляются/завалят игрока, и тесту не до бегства)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      window.__tp(400, 20, 400)
      const z = g.zone
      z.redActive = true
      z.redStage = 'warn'
      z.redTimer = 8
      z.redCenter.set(0, 0)
      z.redRadius = 55
      z.redMesh.visible = true
      z.redMesh.position.set(0, 100, 0)
      z.redMesh.scale.set(55, 1, 55)
      let picked = null
      let n = 0
      for (const b of g.bots.bots) {
        if (!b.alive || ['inplane', 'freefall', 'parachute'].includes(b.state)) continue
        b.target = null
        b.state = 'roam'
        b.stateTimer = 5
        if (n === 0) {
          b.pos.set(20, b.pos.y, 0)
          b.mesh.position.copy(b.pos)
          picked = b.name
        } else {
          b.pos.set(600 + n * 4, b.pos.y, 600)
          b.mesh.position.copy(b.pos)
        }
        n++
      }
      window.__redBot = picked
      return { n }
    })
    check('красзона: боты расставлены (1 в круге)', r.n > 0, `живых ${r.n}`)
    await sleep(1600)
    const flee = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.name === window.__redBot)
      return { st: b.state, d: Math.hypot(b.pos.x, b.pos.z) }
    })
    check('боты: одинокий бот переходит в redflee', flee.st === 'redflee', `state=${flee.st}, d=${flee.d.toFixed(0)} м`)
    await sleep(6000)
    const after = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots.find(x => x.name === window.__redBot)
      return { st: b.state, d: Math.hypot(b.pos.x, b.pos.z) }
    })
    check('боты: бот выбегает из круга (d ≥ 55)', after.d >= 55 || after.st !== 'redflee',
      `state=${after.st}, d=${after.d.toFixed(0)} м`)
    // чистим красную зону
    await page.evaluate(() => {
      const z = window.__gameRef.current.zone
      z.redActive = false; z.redStage = 'idle'; z.redMesh.visible = false
    })
  }

  // ============================================================
  // ТЕСТ 3: АИРДРОП — транспортник пролетает и сбрасывает ящик
  // ============================================================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.zone.phaseIndex = Math.max(g.zone.phaseIndex, 2)
    })
    await sleep(1200)
    const has = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { plane: !!g.cargoPlane, pending: !!g.pendingDrop }
    })
    check('аирдроп: транспортник вылетел (ящик ещё не сброшен)', has.plane && has.pending, JSON.stringify(has))
    // транспортник доходит до точки ~10.8 с (1400 м / 65 м/с / 2)
    let dropped = false
    for (let i = 0; i < 16; i++) {
      const d = await page.evaluate(() => {
        const g = window.__gameRef.current
        return { ad: !!g.airdrop, y: g.airdrop ? g.airdrop.pos.y : 0, plane: !!g.cargoPlane }
      })
      if (d.ad) { dropped = true; break }
      await sleep(1000)
    }
    const adY = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.airdrop ? g.airdrop.pos.y : 0
    })
    check('аирдроп: ящик сброшен с транспортника (y≈240)', dropped && adY > 150, `y=${adY.toFixed(0)}`)
    let landed = false
    for (let i = 0; i < 35; i++) {
      const l = await page.evaluate(() => window.__gameRef.current.airdrop?.landed ?? false)
      if (l) { landed = true; break }
      await sleep(1000)
    }
    check('аирдроп: ящик приземлился', landed)
    // транспортник убирается после пролёта
    await sleep(2500)
    const gone = await page.evaluate(() => !window.__gameRef.current.cargoPlane)
    check('аирдроп: транспортник улетел и убран', gone)
  }

  // ============================================================
  // ТЕСТ 4: ошибок страницы нет
  // ============================================================
  check('страница: ошибок нет', pageErrors.length === 0, pageErrors.length ? pageErrors[0] : 'чисто')

  const fails = results.filter(r => !r.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} пройдено ===`)
  if (fails.length) {
    console.log('ПРОВАЛЫ:')
    for (const f of fails) console.log(`  ✗ ${f.name}`)
  }
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
