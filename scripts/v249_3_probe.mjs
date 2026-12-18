// v249_3_probe.mjs — живой зонд v249.3: расстановка докачанных моделей
// (window.__sf249_3: вода/уклон/дорога/наложение), кабаны, летающие
// модели, ошибки консоли. Нужен статик-сервер на 8099 в desktop-web/.
// Память песочницы 4 ГБ: отчёт снимается В МОМЕНТ готовности паспорта
// (раньше страница доживала до OOM swiftshader через ~6 с рендера),
// каждые 3 с печатается JS-куча/RSS рендера.
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', ...(process.argv[2] === 'single' ? ['--single-process', '--no-zygote'] : []), '--js-flags=--max-old-space-size=2560', '--enable-precise-memory-info'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
const logs = []
page.on('console', m => { const t = m.text(); logs.push(t); if (/^\[/.test(t)) console.log('[pg]', t.slice(0, 140)) })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))
const rss = () => { try { return execSync("ps -eo rss,args | grep -i 'chrome-headless' | grep -v grep | sort -rn | awk '{t=\"main\"; for(i=2;i<=NF;i++){ if ($i ~ /^--type=/) t=substr($i,8) } printf \"%s=%dM \", t, int($1/1024)}'", { encoding: 'utf8' }).trim() } catch { return '?' } }
await page.goto('http://127.0.0.1:8099/index.html#' + (process.argv[3] ?? 'probe?quality=low&bots=0&lite=1'), { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
await page.click('text=НАЧАТЬ МАТЧ')
const t0 = Date.now()
while (Date.now() - t0 < 270000) {
  await new Promise(r => setTimeout(r, 1500))
  const st = await page.evaluate(() => ({ n: (window.__sf249_3 ?? []).length, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), mem: window.__game?.renderer?.info?.memory, t: Math.round((performance.now() - window.__t0) / 1000) })).catch(() => null)
  if (!st) { console.log('страница недоступна, стоп'); break }
  console.log(`t+${Math.round((Date.now() - t0) / 1000)}с паспорт ${st.n} шт, куча ${st.heap} МБ, geo ${st.mem?.geometries} tex ${st.mem?.textures}, rss ${rss()} МБ`)
  if (st.n > 20) break
}
const rep = await page.evaluate(() => {
  const g = window.__game
  const list = (window.__sf249_3 ?? []).map(s => `${s.key.padEnd(20)} x ${s.x.toFixed(0).padStart(5)} z ${s.z.toFixed(0).padStart(5)} y ${s.y.toFixed(1).padStart(6)}  ${s.hx.toFixed(1)}×${s.hz.toFixed(1)}  ${s.warn}`)
  const animals = {}
  for (const a of g?.fauna?.animals ?? []) animals[a.kind] = (animals[a.kind] ?? 0) + 1
  const boars = (g?.fauna?.animals ?? []).filter(a => a.kind === 'boar').map(a => ({ hp: a.hp, clips: Object.keys(a.clips ?? {}), meshes: a.group.children.length, hq: !!a.mixer, y: +a.group.position.y.toFixed(2) }))
  const props = {}
  for (const o of g?.scene?.children ?? []) { const n = String(o.name); if (n.startsWith('worldprop:')) props[n.slice(10)] = (props[n.slice(10)] ?? 0) + 1 }
  const flyers = (g?.sfFlyers ?? []).map(f => ({ y: +f.y.toFixed(1), r: f.r, w: f.w, pos: [+f.obj.position.x.toFixed(1), +f.obj.position.y.toFixed(1), +f.obj.position.z.toFixed(1)] }))
  const mixers = (g?.sfMixers ?? []).length
  const lootKinds = {}
  for (const e of g?.loot?.entities ?? []) lootKinds[e.item.kind + ':' + e.item.id] = (lootKinds[e.item.kind + ':' + e.item.id] ?? 0) + 1
  const calls = g?.renderer?.info?.render?.calls
  const tris = g?.renderer?.info?.render?.triangles
  const texMem = g?.renderer?.info?.memory?.textures
  return { list, animals, boars, props, flyers, mixers, calls, tris, texMem, lootN: g?.loot?.entities?.length, lootNew: Object.entries(lootKinds).filter(([k]) => /backpack2|flashlight2|knife3|mine|drone/.test(k)) }
}).catch(e => ({ err: String(e) }))
fs.writeFileSync('/tmp/render/v249_3_probe.json', JSON.stringify(rep, null, 1))
console.log('=== ПАСПОРТ (key x z y  hx×hz  предупреждения) ===')
for (const l of rep.list ?? []) console.log(l)
console.log('=== животные:', JSON.stringify(rep.animals), 'кабаны:', JSON.stringify(rep.boars))
console.log('=== worldprop в сцене:', JSON.stringify(rep.props))
console.log('=== летуны:', JSON.stringify(rep.flyers), 'микшеры:', rep.mixers)
console.log('=== рендер: calls', rep.calls, 'tris', rep.tris, 'текстур в GPU', rep.texMem)
console.log('=== лут всего:', rep.lootN, 'новые виды:', JSON.stringify(rep.lootNew))
console.log('=== ошибки/предупреждения:', logs.filter(l => /error|warn|fail|битый|сломан/i.test(l)).length)
for (const l of logs.filter(l => /error|fail|сломан/i.test(l)).slice(0, 8)) console.log('  ', l.slice(0, 160))
if (rep.err) console.log('=== ОТЧЁТ ПАЛ:', rep.err)
await page.screenshot({ path: '/tmp/render/v249_3_probe.jpg', quality: 70 }).catch(() => console.log('скрин не снят'))
await browser.close()
