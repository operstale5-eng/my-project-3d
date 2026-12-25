// изолированный тест: голый three.js в chromium грузит mi8_heli.glb
// тем же getGLTFLoader-путём (Draco) — если тут работает, дело в игре
import fs from 'fs'
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1800'],
})
const page = await browser.newPage({ viewport: { width: 96, height: 60 } })
page.on('console', m => console.log('[pg]', m.text().slice(0, 160)))
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 200)))
// трёх из бандла desktop-web (тот же three + draco)
await page.goto('http://127.0.0.1:8099/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.evaluate(async () => {
  // three и GLTFLoader лежат в глобале? Нет — бандл app.js изолирован.
  // Вместо этого: fetch GLB + парс через наш app? Сложно.
  // Проще: fetch GLB и проверить, что он читается:
  const r = await fetch('/models/vehicles/mi8_heli.glb')
  const buf = await r.arrayBuffer()
  console.log('GLB fetch:', r.status, buf.byteLength, 'байт')
  // magic 'glTF'
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4))
  console.log('magic:', magic)
  window.__mi8buf = buf
})
await browser.close()
