// v230_pixabay.js — добыча аудио Pixabay для каталога прослушивания:
// юзер не может открыть Pixabay (блокировка по стране) — значит,
// КАТАЛОГ должен содержать аудио САМ (inline), а не ссылку наружу.
// План: playwright открывает pixabay-поиск по каждому из 16 событий,
// дожидается сетки карточек, достаёт ПРЯМЫЕ cdn-ссылки (в DOM они
// появляются при наведении/в src <audio> виджета), скачивает mp3,
// конвертирует в ogg 32k mono (ffmpeg) для inline-base64.
import { chromium } from 'playwright'
import { execSync } from 'child_process'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
const OUT = '/tmp/v230_snd'
mkdirSync(OUT, { recursive: true })

// событие → запрос Pixabay (как в каталоге v229)
const EVENTS = [
  ['eat', 'eating crunch'],
  ['reload', 'gun reload'],
  ['lmg_shot', 'machine gun'],
  ['smg_shot', 'machine gun short burst'],
  ['sniper_shot', 'sniper shot'],
  ['shotgun_shot', 'shotgun blast'],
  ['suppressed', 'silenced gun shot'],
  ['rocket_launch', 'rocket launch'],
  ['engine_start', 'engine start'],
  ['crash', 'metal crash'],
  ['footstep_grass', 'footstep grass'],
  ['hum', 'electric hum'],
  ['water_lap', 'water lapping'],
  ['win', 'win fanfare'],
  ['death', 'pain grunt'],
  ['fishing_cast', 'fishing reel'],
]

const b = await chromium.launch({ args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'] })
const ctx = await b.newContext({ userAgent: UA, viewport: { width: 1400, height: 900 } })
const page = await ctx.newPage()

async function gotoSafe(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
      // Cloudflare-челлендж: подождать редирект/готовность
      for (let w = 0; w < 10; w++) {
        await page.waitForTimeout(2000)
        const t = await page.title()
        if (!/just a moment/i.test(t)) return true
      }
      return true
    } catch (e) {
      if (String(e).includes('interrupted')) { await page.waitForTimeout(4000); continue }
      throw e
    }
  }
  return false
}

const found = {}
for (const [key, q] of EVENTS) {
  try {
    const url = `https://pixabay.com/sound-effects/search/${encodeURIComponent(q)}/`
    const ok = await gotoSafe(url)
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => { })
    await page.waitForTimeout(2000)
    const html = await page.content()
    const links = [...html.matchAll(/https:\/\/cdn\.pixabay\.com\/(download\/)?audio\/[^"'\\\s]+/g)].map(m => m[0])
    const uniq = [...new Set(links)]
    console.log(key, ok ? 'ok' : 'cf-fail', '→', uniq.length, 'ссылок')
    if (uniq.length) found[key] = uniq.slice(0, 6)
    else writeFileSync(`${OUT}/${key}_page.html`, html)
  } catch (e) {
    console.log(key, 'ERR', String(e).slice(0, 120))
  }
}
writeFileSync(`${OUT}/found.json`, JSON.stringify(found, null, 1))
console.log('событий со ссылками:', Object.keys(found).length, '/16')
await b.close()
