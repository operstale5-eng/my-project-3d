// v249_5_probe.mjs — живой зонд v249.5: ЛОСЬ отдельным видом.
// Проверяем: в фауне есть и 'deer' (процедурные, без микшера) и 'elk'
// (HQ elk_hq.glb, 53 клипа, микшер), стада не смешаны, лоси на земле.
// Запуск: сначала статик на 8099 из desktop-web/, затем этот скрипт.
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560', '--enable-precise-memory-info'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
const logs = []
page.on('console', m => { const t = m.text(); logs.push(t); if (/^\[/.test(t)) console.log('[pg]', t.slice(0, 150)) })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=1', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
await page.click('text=НАЧАТЬ МАТЧ')
const t0 = Date.now()
let done = false
while (Date.now() - t0 < 270000 && !done) {
  await new Promise(r => setTimeout(r, 1500))
  const st = await page.evaluate(() => {
    const g = window.__game
    const elk = (g?.fauna?.animals ?? []).filter(a => a.kind === 'elk')
    const deer = (g?.fauna?.animals ?? []).filter(a => a.kind === 'deer')
    return { elkN: elk.length, deerN: deer.length, elkHQ: elk.filter(a => a.mixer).length, t: Math.round((performance.now() - (window.__t0 ?? performance.now())) / 1000) }
  }).catch(() => null)
  if (!st) { console.log('страница недоступна, стоп'); break }
  console.log(`t+${st.t}с лосей ${st.elkN} (HQ ${st.elkHQ}), оленей ${st.deerN}`)
  if (st.elkHQ >= 8 && st.deerN >= 12) done = true   // 10 лосей должны стать HQ
}
const rep = await page.evaluate(() => {
  const g = window.__game
  const by = {}
  for (const a of g?.fauna?.animals ?? []) by[a.kind] = (by[a.kind] ?? 0) + 1
  const elks = (g?.fauna?.animals ?? []).filter(a => a.kind === 'elk').map(a => ({
    hp: a.hp, hq: !!a.mixer, clips: Object.keys(a.clips ?? {}),
    meshes: a.group.children.length, y: +a.group.position.y.toFixed(2),
    scale: +a.scale.toFixed(2), pos: [Math.round(a.pos.x), Math.round(a.pos.z)],
  }))
  const deers = (g?.fauna?.animals ?? []).filter(a => a.kind === 'deer').slice(0, 4).map(a => ({
    hq: !!a.mixer, meshes: a.group.children[0]?.children?.length ?? 0, y: +a.group.position.y.toFixed(2),
  }))
  return { by, elks, deers, calls: g?.renderer?.info?.render?.calls }
}).catch(e => ({ err: String(e) }))
fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v249_5_probe.json', JSON.stringify(rep, null, 1))
console.log('=== ЖИВОТНЫЕ ПО ВИДАМ:', JSON.stringify(rep.by))
console.log('=== ЛОСИ (все):')
for (const e of rep.elks ?? []) console.log('   ', JSON.stringify(e))
console.log('=== ОЛЕНИ (первые 4, процедурные — без микшера):')
for (const d of rep.deers ?? []) console.log('   ', JSON.stringify(d))
console.log('=== рендер calls:', rep.calls)
console.log('=== ошибки:', logs.filter(l => /error|fail|сломан/i.test(l)).length)
for (const l of logs.filter(l => /error|fail|сломан/i.test(l)).slice(0, 6)) console.log('  ', l.slice(0, 160))
if (rep.err) console.log('=== ОТЧЁТ ПАЛ:', rep.err)
await browser.close()
