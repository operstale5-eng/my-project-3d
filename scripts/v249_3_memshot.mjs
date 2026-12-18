// v249_3_memshot.mjs — память на КАЖДУЮ мировую модель: страница
// загружается заново на модель (scripts/glbview на порту 8124), после
// готовности суммируется RSS всех процессов chromium. Ищет модель,
// из-за которой падает полный рендер.
// node scripts/v249_3_memshot.mjs [prefix-filter]
import { execSync } from 'child_process'
import fs from 'fs'
const P = '/home/z/my-project'
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const src = fs.readFileSync(P + '/src/lib/game/props.ts', 'utf8')
const defs = [...src.matchAll(/\[\s*'([a-z0-9_]+)',\s*'([^']+\.glb)',\s*'([^']+)'/g)].map(m => ({ key: m[1], file: m[2], dir: m[3] }))
const filter = process.argv[2] ?? ''
const rssAll = () => execSync("ps -eo rss,comm | grep -i 'chrome-headless' | awk '{s+=$1} END {print int(s/1024)}'", { encoding: 'utf8' }).trim()
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
const base = Number(rssAll())
const out = []
for (const d of defs.filter(d => d.key.includes(filter))) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 240 } })
  const page = await ctx.newPage()
  try {
    await page.goto(`http://127.0.0.1:8124/view.html?m=/models/${d.dir}/${d.file}&h=0&w=320&v=240`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForFunction(() => !!window.__ready, null, { timeout: 60000 })
    const r = await page.evaluate(() => window.__ready)
    const rss = Number(rssAll()) - base
    out.push({ key: d.key, mb: rss, err: r.error ? r.error.slice(0, 60) : '' })
    console.log(`${String(rss).padStart(5)} МБ  ${d.key.padEnd(22)} ${d.file}${r.error ? '  ERROR ' + r.error.slice(0, 80) : ''}`)
  } catch (e) {
    out.push({ key: d.key, mb: -1, err: String(e).slice(0, 80) })
    console.log(`CRASH/FAIL  ${d.key.padEnd(22)} ${d.file}  ${String(e).slice(0, 100)}`)
  }
  await ctx.close()
}
fs.writeFileSync('/tmp/render/memshot.json', JSON.stringify(out, null, 1))
await browser.close()
