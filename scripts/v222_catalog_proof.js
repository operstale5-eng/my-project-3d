// v222.1: пруф экспорта выбора в каталоге — Blob в изолированном
// iframe превью блокируется, поэтому выбор показывается в textarea
// + копирование в буфер. Проверяем на headless-странице.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const fs = require('fs')

const HTML = fs.readFileSync('/home/z/my-project/public/каталог_звуков.html', 'utf8')

const srv = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8')
  res.end(HTML)
}).listen(0, async () => {
  const port = srv.address().port
  const browser = await chromium.launch({ args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } })
  await page.goto('http://localhost:' + port)
  // 1. карточки на месте
  const cards = await page.locator('.card').count()
  // 2. отметить выбор: thunder → удалить, rain → модифицировать, hum → удалить
  await page.check('input[name="sel_thunder"][value="del"]')
  await page.check('input[name="sel_rain"][value="mod"]')
  await page.check('input[name="sel_hum"][value="del"]')
  await page.fill('.note[data-key="thunder"]', 'похоже на выстрел, заменить на настоящий гром')
  // 3. кнопка «Показать мой выбор»
  await page.click(String.raw`button:has-text("Показать мой выбор")`)
  await page.waitForTimeout(300)
  const boxVisible = await page.locator('#exbox').isVisible()
  const taVal = await page.inputValue('#exout')
  console.log('карточек:', cards)
  console.log('поле выбора видно:', boxVisible)
  console.log('текст не пустой:', taVal.length > 50)
  console.log('--- содержимое (первые 20 строк) ---')
  console.log(taVal.split('\n').slice(0, 20).join('\n'))
  // 4. проверка ключевых строк
  const okThunder = /УДАЛИТЬ/.test(taVal) && taVal.includes('thunder')
  const okRain = /МОДИФИЦИРОВАТЬ/.test(taVal) && taVal.includes('rain')
  const okNote = taVal.includes('похоже на выстрел')
  console.log('--- проверки ---')
  console.log('thunder в УДАЛИТЬ:', okThunder)
  console.log('rain в МОДИФИЦИРОВАТЬ:', okRain)
  console.log('комментарий вошёл:', okNote)
  // 5. кнопка копирования (clipboard в headless может отсутствовать —
  // главное, что текст выделен и виден)
  await page.click('.exbtns button').catch(() => {})
  console.log('РЕЗУЛЬТАТ:', cards === 51 && boxVisible && okThunder && okRain && okNote ? 'ПРУФ ОК' : 'ЕСТЬ ПРОБЛЕМЫ')
  await browser.close(); srv.close()
})
