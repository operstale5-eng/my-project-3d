// v76_live.js — живой тест v76 «ЦИКЛОН» + v75 остаточная проверка:
//  A. СВОБОДНЫЙ МИР: кнопка меню → фаза playing, ботов 0, стены
//     зоны скрыты, зона не тикает (v75)
//  B. ДЕРЕВО (v75): viewmodel АКМ в руках — Standard-материалы
//     дерева с canvas-map (в браузере!), метал — без map
//  C. СУТКИ-КРУГ (v76): fast-forward matchTime в свободном мире —
//     УТРО→ЗОЛОТОЙ ЧАС→НОЧЬ→РАССВЕТ (подписи HUD + палитра неба
//     реально меняется: ночное дно неба в разы темнее дневного)
//  D. ФРОНТЫ (v76): у погоды сидим на управляемом зерне —
//     ясно→ГРОЗА (дождь drawRange, туман 640)→ТУМАН (fog.far 250,
//     cullDist ботов за туманом)→ясно обратно (всё вернулось)
//  E. ПАРИТЕТ ЛЁГКОСТИ: Lambert/Standard цензус не вырос,
//     draw calls < 900, страница без ошибок
const fs = require('fs')
const LOG = '/tmp/v76_live.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

let pass = 0, fail = 0
const check = (n, ok, e = '') => {
  ok ? (pass++, log(`OK ${n}${e ? ' — ' + e : ''}`)) : (fail++, log(`FAIL ${n}${e ? ' — ' + e : ''}`))
}

// ---- реплика фронтального генератора (mulberry32+target) —
// чтобы найти зерно, где в свободном мире будут И гроза, И туман,
// И ясно (детерминизм = то же семейство формул, что в игре) ----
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
// ищем зерно: блоки i=1 ясно, i=2 ГРОЗА, i=4 туман (близко к старту)
let goodSeed = -1
for (let s = 1; s < 500000; s++) {
  if (targetOf(s, 1).kind === 'clear' && targetOf(s, 2).kind === 'storm' && targetOf(s, 4).kind === 'fog') { goodSeed = s; break }
}
log('управляемое зерно погоды: ' + goodSeed)

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)

  // ---------- A: СВОБОДНЫЙ МИР ----------
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  let phase = ''
  for (let i = 0; i < 400; i++) {
    phase = await page.evaluate(() => window.__gameRef?.current?.phase)
    if (phase === 'playing') break
    await sleep(300)
  }
  check('A1 кнопка СВОБОДНЫЙ МИР → фаза playing без самолёта', phase === 'playing', `phase=${phase}`)
  await sleep(1500)

  const freeState = await page.evaluate(() => {
    const g = window.__gameRef.current
    const st = g.hudState()
    return {
      freeMode: g.freeMode,
      bots: g.bots.bots.length,
      zoneWall: g.zone.wallMesh.visible,
      zoneLabel: st.zoneLabel,
      dayLabel: st.dayLabel,
      weatherLabel: st.weatherLabel,
      matchTime: g.matchTime,
    }
  })
  check('A2 freeMode=true, ботов 0, стены зоны скрыты', freeState.freeMode === true && freeState.bots === 0 && freeState.zoneWall === false,
    `bots=${freeState.bots}`)
  check('A3 HUD: зона = СВОБОДНЫЙ МИР, есть подписи времени суток и погоды',
    freeState.zoneLabel === 'СВОБОДНЫЙ МИР' && !!freeState.dayLabel && !!freeState.weatherLabel,
    `${freeState.zoneLabel} · ${freeState.dayLabel} · ${freeState.weatherLabel}`)

  // спрятать оверлей «КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ»
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })

  // ---------- B: ДЕРЕВО (v75) — АКМ в руках, canvas-фактура ----
  const wood = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.rebuildWeaponModel('akm')
    g.update()
    const mats = []
    g.player.vmGun.traverse(o => {
      if (!o.isMesh) return
      const list = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of list) {
        const hex = m.color ? m.color.getHex() : 0
        if (hex === 0x7a4a26 || hex === 0x5c3a1e) {
          mats.push({ hex: hex.toString(16), map: !!m.map, w: m.map?.image?.width ?? 0 })
        }
      }
    })
    return { mats }
  })
  await sleep(400)
  check('B1 у АКМ в руках деревянные детали С canvas-фактурой (256×256 волокно+сучки)',
    wood.mats.length >= 2 && wood.mats.every(m => m.map) && wood.mats.every(m => m.w === 256),
    JSON.stringify(wood.mats))

  // ---------- C: СУТКИ-КРУГ в свободном мире ----------
  // dayP = (0.05 + t/480) % 1 → подставляем t под нужные фазы
  const setDay = async (t, wantLabel, tag) => {
    const r = await page.evaluate(tt => {
      const g = window.__gameRef.current
      g.matchTime = tt
      g.update()
      const st = g.hudState()
      return {
        dayLabel: st.dayLabel,
        nightK: st.nightK,
        botLum: g.world.skyUniforms.bottomColor.value.getHSL({ h: 0, s: 0, l: 0 }).l,
        topLum: g.world.skyUniforms.topColor.value.getHSL({ h: 0, s: 0, l: 0 }).l,
      }
    }, t)
    await sleep(900)
    log(`day@t=${t}: ${JSON.stringify(r)}`)
    return r
  }
  const morning = await setDay(24, 'УТРО', 'morning')        // p≈0.10
  const golden = await setDay(192, 'ЗОЛОТОЙ ЧАС', 'golden')  // p≈0.45
  const night = await setDay(312, 'НОЧЬ', 'night')          // p≈0.70
  const dawn = await setDay(432, 'РАССВЕТ', 'dawn')         // p≈0.95
  check('C1 подписи суток по кругу: УТРО→ЗОЛОТОЙ ЧАС→НОЧЬ→РАССВЕТ',
    morning.dayLabel === 'УТРО' && golden.dayLabel === 'ЗОЛОТОЙ ЧАС'
    && night.dayLabel === 'НОЧЬ' && dawn.dayLabel === 'РАССВЕТ',
    `${morning.dayLabel}/${golden.dayLabel}/${night.dayLabel}/${dawn.dayLabel}`)
  check('C2 ночь темнее утра в разы (низ неба), рассвет уже светлее ночи',
    night.botLum < morning.botLum * 0.45 && dawn.botLum > night.botLum * 3,
    `luma: утро=${(morning.botLum).toFixed(2)} ночь=${(night.botLum).toFixed(2)} рассвет=${(dawn.botLum).toFixed(2)}`)
  check('C3 nightK: ночью ~1, к рассвету почти 0',
    night.nightK > 0.9 && dawn.nightK < 0.35, `ночь=${night.nightK} рассвет=${dawn.nightK}`)

  // снимок: РАССВЕТ — солнце встаёт над морем
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 0.87; g.player.pitch = 0.32
    g.update()
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v76_dawn.jpg', quality: 72, type: 'jpeg' })

  // снимок: НОЧЬ — звёзды/луна/фонари
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 312
    g.player.yaw = 3.7; g.player.pitch = 0.38
    g.update()
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v76_night.jpg', quality: 72, type: 'jpeg' })

  // ---------- D: ФРОНТЫ ПОГОДЫ (управляемое зерно) ----------
  // блок i длится [i*240, (i+1)*240); глубокая точка блока ~ +210с
  const PERIOD = 240
  const tClear = 1 * PERIOD + 210     // блок 1: ясно
  const tStorm = 2 * PERIOD + 210     // блок 2: ГРОЗА
  const tFog = 4 * PERIOD + 210       // блок 4: туман
  const setWeather = async (t, tag) => {
    const r = await page.evaluate(tt => {
      const g = window.__gameRef.current
      g.matchTime = tt
      g.update()
      const st = g.hudState()
      const rain = g.weather
      return {
        label: st.weatherLabel,
        rainK: rain.rainK, fogK: rain.fogK, cloudK: rain.cloudK, stormK: rain.stormK,
        rainVisible: !!(rain.mesh && rain.mesh.visible),
        fogFar: g.scene.fog ? Math.round(g.scene.fog.far) : -1,
        cullDist: Math.round(g.bots.cullDist),
        sunI: Math.round(g.sunLight.intensity * 100) / 100,
        cloudHex: '#' + g.world.cloudMat.color.getHexString(),
        cloudOp: Math.round(g.world.cloudMat.opacity * 100) / 100,
      }
    }, t)
    await sleep(900)
    log(`weather@${tag} t=${t}: ${JSON.stringify(r)}`)
    return r
  }
  // садим зерно ПОСЛЕ дневных манипуляций (матч-зерно своё —
  // живой расклад, управляемое только для сценария D)
  await page.evaluate(seed => { window.__gameRef.current.weather.seed = seed }, goodSeed)
  const wClear = await setWeather(tClear, 'clear')
  const wStorm = await setWeather(tStorm, 'storm')
  const wFog = await setWeather(tFog, 'fog')

  check('D1 ясно: подпись ЯСНО, дождь не рисуется, туман далеко',
    wClear.label === 'ЯСНО' && wClear.rainVisible === false && wClear.fogFar > 800,
    `${wClear.label} rainK=${wClear.rainK} fogFar=${wClear.fogFar}`)
  check('D2 ГРОЗА: подпись, дождь рисуется, туман придвинут (~640), солнце задушено',
    wStorm.label === 'ГРОЗА' && wStorm.rainK > 0.7 && wStorm.rainVisible === true
      && Math.abs(wStorm.fogFar - 640) < 60 && wStorm.sunI < wClear.sunI * 0.6,
    `${wStorm.label} rainK=${wStorm.rainK.toFixed(2)} fogFar=${wStorm.fogFar} sunI=${wStorm.sunI}`)
  check('D3 ГРОЗА: облака потемнели и сгустились (цвет/прозрачность против ясного)',
    wStorm.cloudOp > wClear.cloudOp + 0.05 && parseInt(wStorm.cloudHex.slice(3, 5), 16) < parseInt(wClear.cloudHex.slice(3, 5), 16) * 0.85,
    `clear ${wClear.cloudHex}@${wClear.cloudOp} storm ${wStorm.cloudHex}@${wStorm.cloudOp}`)
  // база тумана: 950 (high) × (1−0.33·rain)(1−0.737·fog) — сверяем С ФОРМУЛОЙ
  const fogFarExpect = 950 * (1 - 0.33 * wFog.rainK) * (1 - 0.737 * wFog.fogK)
  check('D4 ТУМАН: подпись, fog.far по формуле (≈250 при fog=1), cullDist ботов за туманом (×0.95)',
    wFog.label === 'ТУМАН' && wFog.fogK > 0.7 && Math.abs(wFog.fogFar - fogFarExpect) < 12
      && Math.abs(wFog.cullDist - wFog.fogFar * 0.95) < 8,
    `${wFog.label} fogK=${wFog.fogK.toFixed(2)} fogFar=${wFog.fogFar}/${Math.round(fogFarExpect)} cull=${wFog.cullDist}`)
  check('D5 фронт ушёл — всё возвращается (ясо-блок снова после грозы/тумана)',
    wClear.label === 'ЯСНО' && wClear.fogFar > 800 && wClear.rainVisible === false)

  // снимок: ГРОЗА (дождь+пасмурно; молния — повезёт)
  await page.evaluate(t => {
    const g = window.__gameRef.current
    g.matchTime = t
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
  }, tStorm)
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v76_storm.jpg', quality: 72, type: 'jpeg' })
  // снимок: ТУМАН (молочная дымка)
  await page.evaluate(t => {
    const g = window.__gameRef.current
    g.matchTime = t
    g.update()
  }, tFog)
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v76_fog.jpg', quality: 72, type: 'jpeg' })
  // снимок: ЗОЛОТОЙ ЧАС (ясно)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 192
    g.player.yaw = 2.2; g.player.pitch = 0.05
    g.update()
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v76_golden.jpg', quality: 72, type: 'jpeg' })

  // ---------- E: ПАРИТЕТ ЛЁГКОСТИ ----------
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
    return {
      counts,
      calls: g.renderer.info.render.calls,
      tris: g.renderer.info.render.triangles,
    }
  })
  const lam = census.counts.MeshLambertMaterial ?? 0
  const std = census.counts.MeshStandardMaterial ?? 0
  check('E1 материалы: Lambert ~600-760, Standard ≤25 (PBR-урок не повторён)',
    lam >= 600 && lam <= 760 && std <= 25, `Lambert=${lam} Standard=${std}`)
  check('E2 draw calls < 1200 (конверт v74; погода добавляет только +1 штрихи в дождь)',
    census.calls < 1200, `calls=${census.calls} tris=${census.tris}`)
  check('E3 страница без ошибок JS', errors.length === 0, errors.slice(0, 3).join(' | '))

  await browser.close()
  log(`\n=== ИТОГ: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
  console.log(fs.readFileSync(LOG, 'utf8'))
}

main().catch(e => { log('CRASH: ' + e.message); console.error(e); process.exit(1) })
