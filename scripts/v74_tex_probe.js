// v74_tex_probe.js — изолированная проверка РИСУНКА черепицы:
// тот же код makeShingleTexture на пустой странице, увеличение ×2
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const DRAW = `
// точная копия makeShingleTexture() из textures.ts (v74, 512px, полумесяцы)
function rnd(a, b) { return a + Math.random() * (b - a) }
const cv = document.createElement('canvas')
cv.width = 512; cv.height = 512
const g = cv.getContext('2d')
g.fillStyle = '#8f8f8f'
g.fillRect(0, 0, 512, 512)
const rows = 6
const rh = 512 / rows
const tw = 85
for (let r = 0; r < rows; r++) {
  const off = (r % 2) * (tw / 2)
  for (let x = -tw; x < 512; x += tw) {
    const px = x + off, py = r * rh
    const v = Math.round(rnd(158, 232))
    const grad = g.createLinearGradient(0, py, 0, py + rh)
    grad.addColorStop(0, 'rgb(' + v + ',' + Math.round(v * 0.955) + ',' + Math.round(v * 0.90) + ')')
    grad.addColorStop(0.55, 'rgb(' + (v - 18) + ',' + Math.round((v - 18) * 0.92) + ',' + Math.round((v - 18) * 0.85) + ')')
    grad.addColorStop(1, 'rgb(' + (v - 62) + ',' + Math.round((v - 62) * 0.90) + ',' + Math.round((v - 62) * 0.82) + ')')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(px, py + 1)
    g.lineTo(px + tw, py + 1)
    g.lineTo(px + tw, py + rh - 6)
    g.quadraticCurveTo(px + tw / 2, py + rh + 10, px, py + rh - 6)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(0,0,0,0.22)'
    g.fillRect(px, py + 2, 2, rh - 12)
    g.strokeStyle = 'rgba(0,0,0,0.24)'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(px + 24, py + 2)
    g.quadraticCurveTo(px + 24, py + rh - 10, px + 16, py + rh - 4)
    g.stroke()
    g.beginPath()
    g.moveTo(px + 60, py + 2)
    g.quadraticCurveTo(px + 60, py + rh - 10, px + 68, py + rh - 4)
    g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.10)'
    g.fillRect(px + 2, py + 2, tw - 4, 3)
    if (Math.random() < 0.18) {
      g.fillStyle = 'rgba(58,72,40,0.12)'
      g.beginPath()
      g.ellipse(px + rnd(8, 76), py + rh - rnd(6, 14), rnd(4, 10), rnd(2, 4), 0, 0, Math.PI * 2)
      g.fill()
    }
  }
}
for (let r = 0; r < rows; r++) {
  const off = (r % 2) * (tw / 2)
  for (let x = -tw; x < 512; x += tw) {
    const px = x + off, py = r * rh
    g.beginPath()
    g.moveTo(px, py + rh - 7)
    g.quadraticCurveTo(px + tw / 2, py + rh + 10, px + tw, py + rh - 7)
    g.lineWidth = 5
    g.strokeStyle = 'rgba(0,0,0,0.32)'
    g.stroke()
  }
}
// показать ×1.5 (768) на весь экран
const big = document.createElement('canvas')
big.width = 768; big.height = 768
const bg = big.getContext('2d')
bg.imageSmoothingEnabled = false
bg.drawImage(cv, 0, 0, 768, 768)
big.style.position = 'fixed'
big.style.left = '0'; big.style.top = '0'
document.body.style.margin = '0'
document.body.appendChild(big)
`

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 768, height: 768 } })
  await page.goto('about:blank')
  await page.evaluate(DRAW)
  await page.screenshot({ path: '/tmp/v74_tex_canvas.png' })
  await browser.close()
  console.log('canvas shot: /tmp/v74_tex_canvas.png')
}
main().catch(e => { console.error(e.message); process.exit(1) })
