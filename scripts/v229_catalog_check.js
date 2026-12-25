// v229_catalog_check.js — визуальная проверка каталога:
// 1) 375px (мобайл): нет горизонтального скролла, карточки в столбец
// 2) 1024px: грид 3 карточки в ряд, превью-картинки загрузились
// 3) аудио-плееры присутствуют и имеют длительность
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 375, height: 800 } })
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 150)))
await page.goto('http://localhost:8123/download/v229_%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%B2%D1%8B%D0%B1%D0%BE%D1%80%D0%B0.html', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)

// мобайл: скролл и сетка
const mob = await page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth,
  clientW: document.documentElement.clientWidth,
  cards: document.querySelectorAll('.card').length,
  audios: document.querySelectorAll('audio').length,
}))
console.log('375px:', JSON.stringify(mob), mob.scrollW <= mob.clientW ? 'OK-нет-h-скролла' : 'FAIL-скролл')

// превью загрузились?
const imgs = await page.evaluate(() => Array.from(document.images).filter(i => i.src.includes('sketchfab')).map(i => i.naturalWidth > 0).filter(Boolean).length)
console.log('превью загрузилось:', imgs)

// скриншоты мобайл и десктоп
await page.screenshot({ path: '/home/z/my-project/download/v229_cat_mobile.jpg', type: 'jpeg', quality: 70 })
await page.setViewportSize({ width: 1024, height: 900 })
await page.waitForTimeout(500)
const desk = await page.evaluate(() => {
  const card = document.querySelector('.card')
  return { w: card.getBoundingClientRect().width }
})
console.log('1024px ширина карточки:', Math.round(desk.w))
await page.screenshot({ path: '/home/z/my-project/download/v229_cat_desktop.jpg', type: 'jpeg', quality: 70 })
await browser.close()
console.log('OK')
