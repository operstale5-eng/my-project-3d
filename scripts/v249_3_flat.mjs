// v249_3_flat.mjs — подбор ровных площадок для моделей v249.3 через
// __sf.flat() страницы scripts/sfview (мир + кит, код паспорта из game.ts).
// node scripts/v249_3_flat.mjs winter|summer name:x:z:hx:hz[:R] ...
// env AVOID="x,z,hx,hz;x,z,hx,hz" — уже занятые площадки (их не предлагать)
import { spawn } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const season = process.argv[2] === 'winter' ? 1 : 0
const srv = spawn('python3', ['-m', 'http.server', '8125', '--directory', path.join(P, 'scripts/sfview/dist')], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 800))
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--single-process', '--no-zygote', '--js-flags=--max-old-space-size=2048'] })
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
await page.goto(`http://127.0.0.1:8125/index.html?winter=${season}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
for (let i = 0; i < 80; i++) { await new Promise(r => setTimeout(r, 3000)); const ph = await page.evaluate(() => window.__sf?.phase).catch(() => 'CRASH'); if (ph === 'ready' || String(ph).startsWith('error') || ph === 'CRASH') { console.log('phase', ph); break } }
const AVOID = (process.env.AVOID ?? '').split(';').filter(Boolean).map(s => s.split(',').map(Number))
for (const q of process.argv.slice(3)) {
  const [name, x, z, hx, hz, R] = q.split(':')
  const r = await page.evaluate(([x, z, hx, hz, R, avoid]) => window.__sf.flat(x, z, hx, hz, R, 2, avoid), [Number(x), Number(z), Number(hx), Number(hz), Number(R ?? 60), AVOID])
  console.log(`== ${name} вокруг (${x},${z}) подошва ${hx}×${hz}: вариантов ${r.n}`)
  for (const b of r.best) console.log(`   x ${b.x} z ${b.z}  уклон ${b.slope} м  y ${b.y}  сдвиг ${b.d} м  дорога ${b.road} м`)
}
await browser.close()
srv.kill()
