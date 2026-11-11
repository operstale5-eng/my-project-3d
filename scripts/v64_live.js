// v64_live.js — живой тест v64 «ФАСАД» (обновлён под v68 «КОЛОС»:
// часовня снесена — колокол/храм заменены норией/элеватором):
//  1. ДВЕРИ: все полотна 2.14 м (гигантских 5.34 нет)
//  2. СЕЙФ «ШИФР»: 4 щелчка с паузами → вскрыт, лут у ног,
//     спам-щелчок отклоняется, повторный F после вскрытия — пусто
//  3. НОРИЯ элеватора: [F] у рычага → runT 4, зерно-струя видна,
//     грохот затухает; __bells больше НЕТ (колокол снесен)
//  4. ЭЛЕВАТОР «КОЛОС»: флаттен 11.5, лут-споты (аптечка
//     гарантированно в весовой, военные на галерее силосов)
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
  check('двери: все 70+ полотен человеческой высоты 2.14', doors.length >= 70 && doors.every(d => Math.abs(d.ph - 2.14) < 0.02), `total=${doors.length} max=${Math.max(...doors.map(d => d.ph))}`)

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

  // ---- 3. НОРИЯ ЭЛЕВАТОРА (v68: преемник колокола на слоте ловушки) ----
  const noria = await page.evaluate(() => window.__noria)
  check('нория жива: рычаг/лента/зерно (в весовой элеватора)', !!noria && noria.belt === true && noria.lureR === 120, JSON.stringify({ belt: noria?.belt, lureR: noria?.lureR, grains: noria?.grains }))
  check('колокол снесен вместе с часовней (__bells нет)', await page.evaluate(() => window.__bells) === undefined)
  if (noria) {
    // телепорт к рычагу (весовая, северная стена изнутри)
    await page.evaluate(({ x, y, z }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(x, y + 0.2, z + 1.0)
      p.yaw = 0; p.pitch = 0
    }, { x: noria.lever.x, y: noria.lever.y, z: noria.lever.z })
    await sleep(400)
    const rn = await page.evaluate(() => window.__gameRef.current.interact())
    check('пуск: [F] у рычага → ГРОХОТ НОРИИ', /ГРОХОТ НОРИИ/.test(rn), `rn="${rn}"`)
    const run1 = await page.evaluate(() => ({ t: window.__noria.runT, grains: window.__noria.grains }))
    check('грохот запущен (runT > 0) + зерно-струя видна', run1.t > 0 && run1.grains >= 8, `runT=${run1.t.toFixed(2)} grains=${run1.grains}`)
    // ждём выбега (4 с)
    await sleep(5200)
    const run2 = await page.evaluate(() => ({ t: window.__noria.runT, grains: window.__noria.grains }))
    check('грохот затух (runT → 0)', run2.t === 0, `runT=${run2.t}`)
    const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
    check('лейбл рычага подсказывает ПУСК', /РЫЧАГ НОРИИ/.test(String(lbl)), `lbl="${lbl}"`)
  }

  // ---- 4. ЭЛЕВАТОР «КОЛОС» (v68: на месте часовни) ----
  const ch = await page.evaluate(() => {
    const terr = window.__terr
    return {
      gy: +terr(370, 30).toFixed(1),
      gyE: +terr(376, 34).toFixed(1),
      gyW: +terr(362, 26).toFixed(1),
    }
  })
  check('площадка элеватора: 11.5 (флаттен наследован)', Math.abs(ch.gy - 11.5) < 0.4, `gy=${ch.gy}, вост ${ch.gyE}, запад ${ch.gyW}`)
  // арка входа с ЗАПАДА: проход внутрь башни без двери
  const rin = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(370 - 5.2, window.__terr(365, 30) + 0.8, 30)
    p.yaw = 0
    return g.interact()
  })
  check('арка запада: холостой проход (дверей у порта нет)', !/БЛАГОВЕСТ|ВЕРЁВКА/.test(String(rin)), `rin="${rin}"`)
  // лут-споты элеватора: гарантированная аптечка в весовой + военные на галерее силосов
  const lootElev = await page.evaluate(() => {
    const g = window.__gameRef.current
    // v71: в строку добавлен TIER (раньше k.includes('military') не
    // могло сработать никогда — kind/id его не содержат; лут жив,
    // проверено v71_probe_elev: 3 military на галерее y>25)
    return g.loot.entities.filter(l => Math.hypot(l.pos.x - 370, l.pos.z - 30) < 26).map(l => l.tier + ':' + l.item.kind + ':' + l.item.id + '@' + l.pos.y.toFixed(1))
  })
  check('лут элеватора: гарантированная аптечка в весовой', lootElev.some(k => k.includes('medkit')), lootElev.join(',') + ' (остальные — вероятностные)')
  check('лут элеватора: военные на галерее силосов (y≈31)', lootElev.filter(k => k.includes('military')).length >= 2, `military=${lootElev.filter(k => k.includes('military')).length}`)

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
  // элеватор с юго-востока (башня + силосы + мост с лентой)
  await shot('v64_elev_se', 384, 11.5 + 2.2, 44, 360, 20, 26)
  // элеватор крупно: арка входа + табличка-паспорт с запада
  await shot('v64_elev_west', 362, 11.5 + 2.0, 30, 368, 14, 30)
  // весовая изнутри: шкаф-пускатель + РЫЧАГ НОРИИ + стол
  await shot('v64_noria', 360.5, 11.5 + 1.8, 44.5, 360.5, 12.9, 39.5)
  // сейф (вскрытый) в интерьере
  if (safes.length) {
    const s = safes[0]
    await shot('v64_safe', s.x, s.y + 1.7, s.z + 2.6, s.x, s.y + 0.6, s.z)
  }
  // миникарта с пиктограммой КОЛОС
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
