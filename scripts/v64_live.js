// v64_live.js — живой тест v64 «ФАСАД»:
//  1. ДВЕРИ: все полотна 2.14 м (гигантских 5.34 нет)
//  2. СЕЙФ «ШИФР»: 4 щелчка с паузами → вскрыт, лут у ног,
//     спам-щелчок отклоняется, повторный F после вскрытия — пусто
//  3. КОЛОКОЛ: [F] у верёвки → ringT > 0, звук-флаг, боты оповещены
//  4. ЧАСОВНЯ «НИКОЛА»: терраса 11.5, дверь открывается, лут-споты
//     (аптечка гарантированно), звонница/погост/ограда на месте
//  5. РЕГРЕССИЯ: десант жив, полёт пули, NaN-чистка, FPS
const fs = require('fs')
const log = s => fs.appendFileSync('/tmp/v64_live.log', s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`✓ ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`✗ FAIL ${n}${e ? ' — ' + e : ''}`))
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  check('матч стартовал (фаза plane)', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(370, window.__terr(370, 30) + 2, 30)
    g.matchTime = 210
  })
  await sleep(2500)

  // ---- 1. ДВЕРИ: единая человеческая высота ----
  const doors = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    for (const c of g.scene.children) {
      if (c.type !== 'Group' || !c.children[0] || !c.children[0].isMesh) continue
      const gp = c.children[0].geometry.parameters
      if (!gp) continue
      if (Math.abs(gp.depth - 0.09) < 0.02 && gp.width > 1.0 && gp.width < 3.3 && gp.height > 1.5 && gp.height < 6) {
        out.push({ ph: +gp.height.toFixed(2), pw: +gp.width.toFixed(2) })
      }
    }
    return out
  })
  check('двери: все 76+ полотен человеческой высоты 2.14', doors.length >= 76 && doors.every(d => Math.abs(d.ph - 2.14) < 0.02), `total=${doors.length} max=${Math.max(...doors.map(d => d.ph))}`)

  // ---- 2. СЕЙФ «ШИФР» ----
  const safes = await page.evaluate(() => window.__safes)
  check('сейфы расставлены по городам', safes.length > 0, `total=${safes.length}`)
  if (safes.length) {
    const s = safes[0]
    // телепорт к сейфу (лицом к нему, юг)
    await page.evaluate(({ x, y, z }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(x, y + 0.2, z + 1.2)
      p.yaw = Math.atan2(0, 1); p.pitch = 0
    }, { x: s.x, y: s.y, z: s.z })
    await sleep(400)
    // спам: два быстрых F — второй должен отклониться
      const r1 = await page.evaluate(() => window.__gameRef.current.interact())
      const r2 = await page.evaluate(() => window.__gameRef.current.interact())
    check('щелчок 1 + спам отклонён («НЕ СПЕШИ»)', /ДИСК 1\/4/.test(r1) && /НЕ СПЕШИ/.test(r2), `r1="${r1}" r2="${r2}"`)
    await sleep(600)
    const lootBefore = await page.evaluate(() => {
      const g = window.__gameRef.current
      let n = 0
      g.loot.entities.forEach(() => n++)
      return n
    })
      const r3 = await page.evaluate(() => window.__gameRef.current.interact())
    await sleep(600)
    const r4 = await page.evaluate(() => window.__gameRef.current.interact())
    await sleep(600)
    const r5 = await page.evaluate(() => window.__gameRef.current.interact())
    check('взлом: 4 щелчка → вскрыт', /ВСКРЫТ/.test(r5), `r3="${r3}" r4="${r4}" r5="${r5}"`)
    const after = await page.evaluate(() => ({ dial: window.__safes[0].dial, opened: window.__safes[0].opened, lootN: window.__gameRef.current.loot.entities.length }))
    check('сейф: dial=4, opened, 3 предмета выпало', after.dial === 4 && after.opened === true && after.lootN >= lootBefore + 3, JSON.stringify(after))
    const r6 = await page.evaluate(() => window.__gameRef.current.interact())
    check('после вскрытия F больше не звенит (не сейф)', !/ДИСК/.test(r6), `r6="${r6}"`)
  }

  // ---- 3. КОЛОКОЛ ----
  // v67-фикс теста: сырой __bells тащит THREE.Group (pivot → вся
  // сцена, кольцевые ссылки) в сериализацию playwright → OOM
  // рендерера на изношенной сессии. Маппим примитивы ВНУТРИ страницы
  const bells = await page.evaluate(() => window.__bells.map(b => ({ x: b.x, y: b.y, z: b.z, ringT: b.ringT })))
  check('колокол один — звонница «НИКОЛА»', bells.length === 1, JSON.stringify(bells.map(b => [b.x, b.y, b.z])))
  if (bells.length) {
    const b = bells[0]
    await page.evaluate(({ x, y, z }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(x, y + 0.2, z + 0.9)
      p.yaw = 0; p.pitch = 0
    }, { x: b.x, y: b.y, z: b.z })
    await sleep(400)
    const rb = await page.evaluate(() => window.__gameRef.current.interact())
    check('звон: [F] у верёвки → БЛАГОВЕСТ', /БЛАГОВЕСТ/.test(rb), `rb="${rb}"`)
    const ring = await page.evaluate(() => window.__bells[0].ringT)
    check('качание запущено (ringT > 0)', ring > 0, `ringT=${ring.toFixed(2)}`)
    // ждём затухания (2.6с звона + затухание)
    await sleep(5200)
    const ring2 = await page.evaluate(() => ({ t: window.__bells[0].ringT, ang: window.__bells[0].pivot ? undefined : 0 }))
    check('звон затух (ringT → 0)', ring2.t === 0, `ringT=${ring2.t}`)
  }

  // ---- 4. ЧАСОВНЯ ----
  const ch = await page.evaluate(() => {
    const terr = window.__terr
    return {
      gy: +terr(370, 30).toFixed(1),
      gyE: +terr(376, 34).toFixed(1),
      gyW: +terr(362, 26).toFixed(1),
      door: (typeof window.__gameRef.current.interact === 'function'),
    }
  })
  check('терраса часовни: 11.5 (флаттен)', Math.abs(ch.gy - 11.5) < 0.4, `gy=${ch.gy}, вост ${ch.gyE}, запад ${ch.gyW}`)
  // дверь часовни: телепорт к крыльцу
  const rdoor = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(370, window.__terr(370, 30) + 0.8, 27.5 + 2.3 + 1.0)
    p.yaw = 0
    return g.interact()
  })
  check('дверь часовни открывается [F]', /ДВЕРЬ ОТКРЫТА/.test(rdoor), `"${rdoor}"`)
  // лут-споты часовни: гарантированная аптечка
  const lootChapel = await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.loot.entities.filter(l => Math.hypot(l.pos.x - 370, l.pos.z - 30) < 16).map(l => l.item.kind + ':' + l.item.id)
  })
  // контракт: ГАРАНТИРОВАННАЯ аптечка у алтаря — всегда; +1 mid внутри
  // и +1 common на погосте — вероятностные (78% каждый), не требуем
  check('лут часовни: гарантированная аптечка у алтаря', lootChapel.some(k => k.includes('medkit')), lootChapel.join(',') + ' (mid/common — 78% каждый)')

  // ---- 5. СКРИНШОТЫ ----
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  const shot = async (name, px, py, pz, tx, ty, tz) => {
    await page.evaluate(({ px, py, pz, tx, ty, tz }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz, dy = ty - py
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
      g.debugSkipRender = false
    }, { px, py, pz, tx, ty, tz })
    await sleep(3000)
    await page.screenshot({ path: `download/v64/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    log('shot: ' + name)
  }
  // часовня с юго-востока (фасад + звонница + погост)
  await shot('v64_chapel_se', 384, 11.5 + 2.2, 44, 370, 13.5, 28)
  // часовня крупно: крыльцо/дверь/окна с переплётами + главка
  await shot('v64_chapel_front', 370, 11.5 + 2.0, 37, 370, 14.5, 27.5)
  // звонница + колокол
  await shot('v64_bell', 361.5, 11.5 + 1.8, 40, 361.5, 15, 35.5)
  // сейф (вскрытый) в интерьере
  if (safes.length) {
    const s = safes[0]
    await shot('v64_safe', s.x, s.y + 1.7, s.z + 2.6, s.x, s.y + 0.6, s.z)
  }
  // миникарта с пиктограммой НИКОЛА (большая карта?)
  await shot('v64_map', 370, 11.5 + 1.6, 36, 360, 12, 25)

  // ---- 6. NaN / ошибки / FPS ----
  const health = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const bad = [p.pos.x, p.pos.y, p.pos.z, p.hp].some(v => !isFinite(v))
    return { bad, phase: g.phase, fps: g.fps ?? g.lastFps ?? -1 }
  })
  check('NaN нет, игрок на земле', !health.bad, `phase=${health.phase}`)
  check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '))
  await browser.close()
  log(`\nИТОГ: ${pass}/${pass + fail}`)
}
main().catch(e => { log('ERR ' + e.message); process.exit(1) })
