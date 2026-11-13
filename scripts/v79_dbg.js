// v79_dbg.js — где виснет: поэтапный лог в файл
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = s => fs.appendFileSync('/tmp/v79_dbg.log', s + '\n')
async function main() {
  fs.writeFileSync('/tmp/v79_dbg.log', '')
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.on('pageerror', e => log('PAGE-EXC: ' + String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') log('PAGE-ERR: ' + m.text().slice(0, 300)) })
  page.on('requestfailed', r => log('REQ-FAIL: ' + r.url().slice(-60) + ' ' + (r.failure()?.errorText || '')))
  log('A: goto...')
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  log('B: sleep 18')
  await sleep(18000)
  let st = await page.evaluate(() => ({
    hasGame: !!window.__gameRef?.current,
    phase: window.__gameRef?.current?.phase,
    menuBtn: !!document.body.textContent.includes('НАЧАТЬ МАТЧ'),
  }))
  log('C: ' + JSON.stringify(st))
  try {
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 30000 })
    log('D: clicked')
  } catch (e) {
    log('D-FAIL: ' + String(e).slice(0, 200))
  }
  for (let i = 0; i < 18; i++) {
    await sleep(5000)
    const s = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return {
        phase: g?.phase,
        soldiers: g?.bots?.bots?.filter(b => b.mesh.userData.soldier)?.length ?? -1,
        pstate: g?.player?.state,
      }
    }).catch(e => ({ err: String(e).slice(0, 120) }))
    log(`E${i}: ` + JSON.stringify(s))
    if (s.soldiers > 0) break
  }
  await browser.close()
  log('DONE')
}
main().catch(e => { log('FATAL ' + String(e).slice(0, 300)); process.exit(1) })
