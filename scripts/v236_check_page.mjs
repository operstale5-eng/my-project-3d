// v236_check_page.mjs — проверка каталога прослушивания v236 в headless-chromium:
// число плееров, каждый фрагмент декодируется и не тишина, карточки заполнены,
// кнопки выбора и копирование работают, на 375 px нет горизонтальной прокрутки.
//   node scripts/v236_check_page.mjs
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('/home/z/.npm-global/lib/node_modules/playwright')
import fs from 'fs'
const PAGE = 'file:///home/z/my-project/download/' + encodeURIComponent('v236_каталог_звуков_животные_и_окружение.html')
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on('pageerror', e => errors.push('pageerror: ' + e.message))
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
await page.goto(PAGE, { waitUntil: 'load', timeout: 120000 })
const report = await page.evaluate(async () => {
  const audios = Array.from(document.querySelectorAll('audio'))
  const cards = Array.from(document.querySelectorAll('.card[data-key]'))
  const ctx = new (window.AudioContext || window.webkitAudioContext)()
  const bad = []
  let decoded = 0, totalSec = 0
  for (const a of audios) {
    const src = a.getAttribute('src') || ''
    if (!src.startsWith('data:audio/ogg;base64,')) { bad.push('src не data-URI: ' + src.slice(0, 40)); continue }
    try {
      const buf = await (await fetch(src)).arrayBuffer()
      const audio = await ctx.decodeAudioData(buf)
      let peak = 0
      for (let c = 0; c < audio.numberOfChannels; c++) {
        const d = audio.getChannelData(c)
        for (let i = 0; i < d.length; i += 7) { const v = Math.abs(d[i]); if (v > peak) peak = v }
      }
      if (audio.duration < 0.5 || peak < 0.01) bad.push(`пустой/тихий фрагмент: ${audio.duration.toFixed(2)} с, пик ${peak.toFixed(3)}`)
      decoded++; totalSec += audio.duration
    } catch (e) { bad.push('не декодируется: ' + e.message) }
  }
  const emptyCards = cards.filter(c => !c.querySelector('.t').textContent.trim() || !c.querySelector('.d a') || !c.querySelector('.m').textContent.trim()).length
  const dupNums = (() => { const seen = {}, d = []; cards.forEach(c => { const n = c.dataset.num; if (seen[n]) d.push(n); seen[n] = 1 }); return d })()
  const groups = {}
  cards.forEach(c => { groups[c.dataset.sec] = (groups[c.dataset.sec] || 0) + 1 })
  // кнопки выбора
  cards[0].querySelector('.keep').click()
  cards[1].querySelector('.drop').click()
  const k = document.getElementById('k').textContent, d = document.getElementById('d').textContent, u = document.getElementById('u').textContent
  document.getElementById('copy').click()
  const out = document.getElementById('out').value
  cards[0].querySelector('.keep').click(); cards[1].querySelector('.keep').click() // вернуть «оставить» обоим
  document.getElementById('copy').click()
  const outAllKeep = document.getElementById('out').value
  try { localStorage.removeItem('v236_choices') } catch (e) {}
  const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth
  return { audios: audios.length, cards: cards.length, decoded, totalSec, bad, emptyCards, dupNums, groups, k, d, u, out, outAllKeepHasNoDrop: outAllKeep.includes('УБРАТЬ: —'), wide }
})
await page.setViewportSize({ width: 375, height: 800 })
await page.waitForTimeout(300)
const mobile = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  wideCards: Array.from(document.querySelectorAll('.card, .bar, h1, h2')).filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).length }))
await page.evaluate(() => window.scrollTo(0, 0))
await page.setViewportSize({ width: 1280, height: 900 })
await page.waitForTimeout(300)
await page.screenshot({ path: '/tmp/render/v236_top.jpg', type: 'jpeg', quality: 60 })
await page.evaluate(() => document.getElementById('s6').scrollIntoView())
await page.waitForTimeout(200)
await page.screenshot({ path: '/tmp/render/v236_night.jpg', type: 'jpeg', quality: 60 })
await page.setViewportSize({ width: 375, height: 800 })
await page.evaluate(() => window.scrollTo(0, 0))
await page.waitForTimeout(200)
await page.screenshot({ path: '/tmp/render/v236_mobile.jpg', type: 'jpeg', quality: 60 })
await browser.close()
const r = report
const ok = r.audios === r.cards + 8 && r.decoded === r.audios && r.bad.length === 0 && r.emptyCards === 0 && r.dupNums.length === 0 &&
  r.k === '1' && r.d === '1' && r.u === String(r.cards - 2) && r.out.includes('ОСТАВИТЬ: 1.1') && r.out.includes('УБРАТЬ: 1.2') &&
  r.outAllKeepHasNoDrop && r.wide === 0 && mobile.overflow === 0 && mobile.wideCards === 0 && errors.length === 0
const lines = [
  ok ? 'КАТАЛОГ v236: ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : 'КАТАЛОГ v236: ЕСТЬ ОШИБКИ',
  `плееров: ${r.audios} (кандидатов ${r.cards} + текущих 8), декодировано: ${r.decoded}, суммарно ${r.totalSec.toFixed(0)} с`,
  `пустых/тихих/несчитываемых: ${r.bad.length} ${JSON.stringify(r.bad)}`,
  `пустых карточек: ${r.emptyCards}, повторов номеров: ${JSON.stringify(r.dupNums)}`,
  `карточек по разделам: ${JSON.stringify(r.groups)}`,
  `кнопки: оставлено ${r.k}, убрано ${r.d}, не решено ${r.u}`,
  `текст выбора: ${r.out.replace(/\n/g, ' | ').slice(0, 160)}`,
  `ширина 1280: переливание ${r.wide}px; ширина 375: переливание ${mobile.overflow}px, широких элементов ${mobile.wideCards}`,
  `ошибок JS: ${errors.length} ${JSON.stringify(errors)}`,
]
fs.writeFileSync('/home/z/my-project/download/v236_пруф_каталог.txt', lines.join('\n') + '\n')
console.log(lines.join('\n'))
