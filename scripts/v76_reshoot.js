// v76_reshoot.js — пересъёмка «денег кадра»: РАССВЕТ с солнечным
// диском и НОЧЬ со звёздами/луной на ЯСНОМ фронте (посадили зерно
// 263: блок 1 = ясно, t=432 → p=0.95; т=312 → p=0.70)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 400; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await sleep(1200)
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
    window.__gameRef.current.weather.seed = 263
  })

  // РАССВЕТ, ясный фронт: солнце 27° над горизонтом на востоке.
  // Выверено окончательно: forward = (−sin yaw, ·, −cos yaw), pitch
  // ПОЛОЖИТЕЛЬНЫЙ = вверх → лицом к солнцу: yaw = −azim, pitch = +elev
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 432           // p=0.95, блок 1 (ясно)
    g.player.yaw = -0.87; g.player.pitch = 0.45
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v76_dawn.jpg', quality: 78, type: 'jpeg' })

  // НОЧЬ, ясный фронт: луна на западе (azim 3.7, elev 34°) + звёзды
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 312           // p=0.70, ночь
    g.player.yaw = -3.7; g.player.pitch = 0.55
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v76_night.jpg', quality: 78, type: 'jpeg' })

  // УТРО (p=0.10) — светлое утро: солнце ~38° на востоке-юго
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 24
    g.player.yaw = -1.5; g.player.pitch = 0.6
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v76_morning.jpg', quality: 78, type: 'jpeg' })

  await browser.close()
  console.log('reshoot done')
}
main().catch(e => { console.error(e); process.exit(1) })
