// v235_proof3.js — финальный пруф: свободный мир → спавн лута →
// СКРЫТЬ оверлей захвата → наклон камеры НА предмет → CDP-скрины
// ammo(фолбэк) → ammo(GLB) → vest → helmet → heal. Память экономим.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--memory-pressure-off'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const log = m => console.log(new Date().toISOString().slice(11, 19), m)
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3000)
  await page.getByRole('button', { name: /СВОБОДНЫЙ МИР/ }).click({ timeout: 15000 })
  for (let i = 0; i < 100; i++) {
    try { if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break } catch { break }
    await sleep(400)
  }
  log('на земле')
  await sleep(2500)
  // спрятать оверлей «кликните для захвата» и прочие подсказки
  await page.evaluate(() => {
    document.querySelectorAll('[class*="overlay"], [class*="capture"], [class*="hint"]').forEach(el => { el.style.display = 'none' })
    // и текст-подсказки по центру
    document.querySelectorAll('div,section').forEach(el => {
      if ((el.childElementCount === 0) && /ЗАХВАТ|КЛИКНИТЕ|захват мыши/i.test(el.textContent || '')) el.style.display = 'none'
    })
  }).catch(() => {})
  const cdp = await page.context().newCDPSession(page)
  const shot = async name => {
    try {
      const s = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 72 })
      fs.writeFileSync('/tmp/v235_' + name + '.jpg', Buffer.from(s.data, 'base64'))
      log('скрин ' + name + ' ок')
    } catch { log('скрин ' + name + ' FAIL') }
  }
  // телепорт + взгляд ВНИЗ на предмет: используем pitch камеры
  const gotoLoot = (kind, ids, dz = 0.4) => page.evaluate(({ kind, ids, dz }) => {
    const g = window.__gameRef.current
    const loot = (g.loot?.entities ?? []).filter(e => e.alive)
    const p = g.player.pos
    const d = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const t = loot.filter(e => e.item.kind === kind && (!ids || ids.includes(e.item.id))).sort((x, y) => d(x) - d(y))[0]
    if (!t) { window.__t = null; return }
    g.player.pos.set(t.pos.x + 0.8, t.pos.y + 1.55, t.pos.z + dz)
    const dx = t.pos.x - g.player.pos.x, dzz = t.pos.z - g.player.pos.z
    g.player.yaw = Math.atan2(-dx, -dzz)
    g.player.pitch = 0.55
    window.__t = { kind: t.item.kind, id: t.item.id }
  }, { kind, ids, dz }).then(() => page.evaluate(() => JSON.stringify(window.__t))).catch(e => 'ERR:' + String(e).slice(0, 60))

  // ОДИН предмет за прогон (аргумент командной строки)
  const target = process.argv[2] || 'vest'
  const plans = {
    vest:   { kind: 'vest',   ids: null, wait: 6000 },
    helmet: { kind: 'helmet', ids: null, wait: 6000 },
    heal:   { kind: 'heal',   ids: ['firstaid', 'medkit', 'energy', 'painkiller'], wait: 6000 },
    gren:   { kind: 'grenade', ids: null, wait: 6000 },
    ammo:   { kind: 'ammo',   ids: null, wait: 6000 },
  }
  const plan = plans[target]
  log(target + ': ' + await gotoLoot(plan.kind, plan.ids, 0.5))
  await sleep(plan.wait)   // GLB подменяет фолбэк
  await shot(target + '_glb')
  const perf = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { calls: g.renderer?.info?.render?.calls ?? -1, tris: (g.renderer?.info?.render?.triangles ?? 0) / 1e6 }
  }).catch(() => null)
  log('perf: ' + JSON.stringify(perf))
  await browser.close().catch(() => {})
  log('ГОТОВО')
})().catch(e => { console.error('FAIL', String(e).slice(0, 150)); process.exit(1) })
