// v249_5_elk_probe.mjs — зонд страницы elkprobe: ЛОСЬ отдельным видом.
// Проверяем: 'elk' есть и HQ (микшер + клипы Walk/Trot), 'deer' —
// процедурные (без микшера, торс из боксов), стада не смешаны.
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const PORT = 8126
import { spawn } from 'child_process'
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', path.join(P, 'scripts/elkprobe/dist')], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 800))
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2048'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
const logs = []
page.on('console', m => logs.push(m.text()))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 240)))
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 60000 })
const t0 = Date.now()
let phase = ''
while (Date.now() - t0 < 90000) {
  await new Promise(r => setTimeout(r, 2000))
  phase = await page.evaluate(() => window.__elk?.phase ?? '').catch(() => 'CRASH')
  const n = await page.evaluate(() => (window.__elk?.animals?.() ?? []).length).catch(() => -1)
  console.log(`t+${Math.round((Date.now() - t0) / 1000)}с phase=${phase} животных=${n}`)
  if (phase === 'ready' || phase === 'CRASH') break
}
const rep = await page.evaluate(() => window.__elk?.animals?.() ?? []).catch(e => [{ err: String(e) }])
const by = {}
for (const a of rep) by[a.kind] = (by[a.kind] ?? 0) + 1
console.log('=== ПО ВИДАМ:', JSON.stringify(by))
console.log('=== ЛОСИ (все):')
for (const a of rep.filter(x => x.kind === 'elk')) console.log('  ', JSON.stringify(a))
console.log('=== ОЛЕНИ (первые 3):')
for (const a of rep.filter(x => x.kind === 'deer').slice(0, 3)) console.log('  ', JSON.stringify(a))
console.log('=== ошибки:', logs.filter(l => /error|fail|сломан/i.test(l)).length)
for (const l of logs.filter(l => /error|fail|сломан/i.test(l)).slice(0, 6)) console.log('  ', l.slice(0, 160))
fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v249_5_elk.json', JSON.stringify({ by, rep }, null, 1))
const shot = await page.screenshot({ quality: 70, type: 'jpeg' }).catch(() => null)
if (shot) fs.writeFileSync('/tmp/render/v249_5_elk.jpg', shot)
await browser.close()
server.kill()
