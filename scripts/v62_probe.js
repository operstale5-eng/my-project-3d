// v62_probe.js — ДИАГНОЗ «20 ботов в одной точке»: реплей реального
// полёта бортом (реальные объекты игры, ускоренно в странице) →
// считаем кластеры landingSpot-ов. Воспроизводит ПРИЧИНУ:
// евклидов d < jumpDist(85..150 м) не срабатывает для точек СБОКУ
// от трассы → у t>0.82 все не прыгнувшие вылетают у выхода и
// перенацеливаются на ОДИН nearestDryLand(exit) ±8 м.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.plane
    const savedT = pl.t, savedActive = pl.active
    // реплей полёта: t 0→1, на каждом шаге — реальный jumpIfClose
    let jumped82 = 0
    for (let t = 0; t <= 1.0001; t += 0.0005) {
      pl.t = Math.min(t, 1)
      pl.update(0)
      const p = pl.pos()
      const exit = pl.rampExit()
      const dir = pl.dir()
      for (const b of g.bots.bots) {
        const was = b.state
        g.bots.jumpIfClose(b, p.x, p.z, dir.x, dir.y, exit, pl.t)
        if (was === 'inplane' && b.state !== 'inplane' && t > 0.82) jumped82++
      }
    }
    // восстановить самолёт
    pl.t = savedT; pl.active = savedActive; pl.mesh.visible = true
    // статистика кластеров landingSpot-ов (R=25 м, связность)
    const spots = g.bots.bots.map(b => ({ x: b.landingSpot.x, z: b.landingSpot.z }))
    const n = spots.length
    const adj = Array.from({ length: n }, () => [])
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) < 25) { adj[i].push(j); adj[j].push(i) }
    }
    const seen = new Array(n).fill(false)
    let biggest = 0, clusters5 = 0
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue
      let size = 0; const stack = [i]; seen[i] = true
      while (stack.length) { const v = stack.pop(); size++; for (const w of adj[v]) if (!seen[w]) { seen[w] = true; stack.push(w) } }
      if (size > biggest) biggest = size
      if (size >= 5) clusters5 += size
    }
    let minD = 1e9
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) minD = Math.min(minD, Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z))
    return { n, jumped82, biggest, clusters5, minD: Math.round(minD), still: g.bots.bots.filter(b => b.state === 'inplane').length }
  })

  console.log(`Ботов: ${res.n}; прыгнули у t>0.82 (куча у выхода): ${res.jumped82}`)
  console.log(`Крупнейший кластер (<25 м): ${res.biggest} ботов; в кластерах ≥5: ${res.clusters5}; min дистанция: ${res.minD} м; осталось в борту: ${res.still}`)
  console.log(`Ошибок страницы: ${errs.length}${errs.length ? ' | ' + errs.slice(0, 2).join(' | ') : ''}`)
  await browser.close()
}

main().catch(e => { console.error('PROBE FAIL:', e); process.exit(1) })
