// v45_grid.js — сетка яркости 4x4 по кадру (поиск чёрной дыры)
const sharp = require('/home/z/.npm-global/lib/node_modules/sharp')

async function grid(file) {
  const meta = await sharp(file).metadata()
  const W = meta.width, H = meta.height
  const cw = W >> 2, ch = H >> 2
  console.log('=== ' + file.split('/').pop() + ` ${W}x${H} (яркость|%<25) ===`)
  for (let r = 0; r < 4; r++) {
    const row = []
    for (let c = 0; c < 4; c++) {
      const buf = await sharp(file)
        .extract({ left: c * cw, top: r * ch, width: cw, height: ch })
        .greyscale().raw().toBuffer()
      let sum = 0, black = 0
      for (const v of buf) { sum += v; if (v < 25) black++ }
      row.push(String(Math.round(sum / buf.length)).padStart(3) + '|' + String(Math.round(black / buf.length * 100)).padStart(2) + '%')
    }
    console.log(row.join('  '))
  }
}

async function main() {
  await grid('/tmp/v45/v45_wheel_top_pov.jpg')
  await grid('/tmp/v45/skyA_pitch07.jpg')
  await grid('/tmp/v45/skyB_pitch015.jpg')
}
main().catch(e => { console.error(e); process.exit(1) })
