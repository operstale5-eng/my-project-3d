// v63_scan5.js — точный скан новой площадки лагеря (-330,-180): высоты +
// изоляция от ВСЕХ локаций (флаттен/радиус) и осей дорог
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  const scan = await page.evaluate(() => {
    const pts = []
    for (let dx = -70; dx <= 70; dx += 14) {
      const row = []
      for (let dz = -70; dz <= 70; dz += 14) {
        const t = window.__terr(-330 + dx, -180 + dz)
        row.push(String(Math.round(t)).padStart(3))
      }
      pts.push(row.join(' '))
    }
    // изоляция от всех городов (без лагеря — старый мир уже содержит ВЁСНУ, учтём)
    const iso = []
    const L = [
      ['КАМЕНКА', -520, 480, 85, 130], ['ПРИМОРСК', -430, -380, 105, 150], ['ДУБКИ', 430, -430, 90, 130],
      ['ЖЕЛЕЗНОГОРСК', 350, 380, 110, 160], ['ЦЕНТРАЛЬНЫЙ', 0, 0, 115, 170], ['ФЕРМА', 40, 180, 70, 100],
      ['ВОЕНБАЗА', 60, -140, 120, 190], ['ЛУГОВОЕ', -180, -160, 80, 120], ['ПИЛОРАМА', -380, 120, 85, 120],
      ['ПОРТ', 540, 100, 100, 140], ['РУИНЫ', -250, -560, 75, 110], ['РАДИОСТАНЦИЯ', 225, 50, 55, 85],
      ['АЭРОДРОМ', 560, -80, 135, 150], ['МАЯК', -768, -135, 40, 55], ['РАЗЪЕЗД', -60, 430, 60, 95],
      ['КАРЬЕР', -455, -75, 55, 150], ['ОБСЕРВАТОРИЯ', -150, -420, 46, 85], ['САНАТОРИЙ', 145, 178, 44, 56],
      ['ВЕТРОПАРК', 40, -555, 100, 105], ['ТЮРЬМА', -60, 620, 80, 92], ['АРТЕЗИАН', -30, -360, 28, 45],
      ['ПАРК', 120, 490, 55, 62], ['МЕТЕО', -265, -296, 16, 30], ['НЕФТЕПРОМЫСЕЛ', 60, 360, 40, 55],
      ['ГЭС', -115, 205, 30, 12], ['СВАЛКА', -610, 95, 30, 42], ['ФАКЕЛ', 505, -235, 26, 38],
    ]
    for (const [name, x, z, r, flat] of L) {
      const d = Math.hypot(x - -330, z - -180)
      iso.push(`${name}: d=${Math.round(d)} (нужно ≥${r + 58}/флат ${flat + 95}) ${d >= r + 58 ? 'OK' : 'КРИТИЧНО'}`)
    }
    return { pts, iso }
  })
  console.log('Высоты (x: -400..-260, z: -250..-110 шаг 14):')
  for (const r of scan.pts) console.log(r)
  console.log('\nИзоляция:')
  for (const i of scan.iso) console.log(' ' + i)
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
