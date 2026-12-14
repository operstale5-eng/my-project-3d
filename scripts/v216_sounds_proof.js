// v216_sounds_proof.js — пруф: ВСЕ сэмплы public/sounds/*.ogg
// декодируются в браузерном AudioContext (headless: беззвучный
// контекст), у каждого есть RMS>порог (не пустой файл), длительность
// разумная. Плюс: список недостающих ключей (останутся на синтезе).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const sounds = fs.readdirSync('public/sounds').filter(f => f.endsWith('.ogg'))
const HTML = `<!doctype html><script>
window.__res = {}
;(async () => {
  const AC = window.AudioContext || window.webkitAudioContext
  const ctx = new AC()
  const list = ${JSON.stringify(sounds)}
  for (const f of list) {
    try {
      const r = await fetch('/sounds/' + f)
      if (!r.ok) throw new Error('HTTP ' + r.status)
      const ab = await r.arrayBuffer()
      const buf = await ctx.decodeAudioData(ab)
      // RMS-проверка: не пустой ли файл
      const d = buf.getChannelData(0)
      let sum = 0, peak = 0
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); sum += v * v; if (v > peak) peak = v }
      const rms = Math.sqrt(sum / d.length)
      window.__res[f] = {
        ok: true, dur: +buf.duration.toFixed(2), rate: buf.sampleRate,
        rms: +rms.toFixed(4), peak: +peak.toFixed(3),
        alive: rms > 0.005 && buf.duration > 0.1,
      }
    } catch (e) {
      window.__res[f] = { ok: false, err: String(e).slice(0, 60) }
    }
  }
  ctx.close()
  console.log('PROOF-DONE ' + Object.keys(window.__res).length)
})()
</script>`

const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(HTML) }
  if (req.url.startsWith('/sounds/')) {
    const p = 'public' + req.url
    if (fs.existsSync(p)) { res.setHeader('content-type', 'audio/ogg'); return res.end(fs.readFileSync(p)) }
  }
  res.statusCode = 404; res.end('nf')
})
srv.listen(3783, async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  page.on('console', m => { if (m.text().includes('PROOF')) console.log('[pg]', m.text()) })
  await page.goto('http://localhost:3783/', { waitUntil: 'domcontentloaded' })
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 2000))
    const done = await page.evaluate(() => Object.keys(window.__res || {}).length).catch(() => 0)
    if (done >= sounds.length) break
  }
  const res = await page.evaluate(() => window.__res)
  let ok = 0, dead = []
  for (const [f, v] of Object.entries(res)) {
    if (v.ok && v.alive) { ok++; console.log(`${f.padEnd(22)} ${v.dur}s rms=${v.rms} peak=${v.peak}`) }
    else { dead.push(f); console.log(`${f.padEnd(22)} FAIL ${v.err || 'silence/empty'}`) }
  }
  console.log(`\nДЕКОДИРУЮТСЯ И ЖИВЫЕ: ${ok}/${sounds.length}`)
  if (dead.length) console.log('МЁРТВЫЕ:', dead.join(', '))
  await browser.close(); srv.close()
  process.exit(0)
})
