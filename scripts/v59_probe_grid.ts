import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT } from '../src/lib/game/world'
// грубая сетка 100 м: ищем БОЛЬШИЕ сухие пустые площадки (без флаттенов)
console.log('     ' + [-700,-600,-500,-400,-300,-200,-100,0,100,200,300,400,500,600].map(x => String(x).padStart(6)).join(''))
for (const z of [600, 500, 400, 300, 200, 100, 0, -100, -200, -300, -400, -500, -600]) {
  let row = String(z).padStart(5) + ' '
  for (const x of [-700,-600,-500,-400,-300,-200,-100,0,100,200,300,400,500,600]) {
    const h = terrainHeight(x, z), ws = waterSurfaceAt(x, z)
    if (ws !== null) { row += '  ~~~ '; continue }
    // близость к флаттенам
    let near = false
    for (const t of TOWNS_LAYOUT) if (Math.hypot(t.x - x, t.z - z) < t.flat + 55) { near = true; break }
    row += (near ? '  ·· ' : '  ### ').replace('###', h > 3 ? '###' : '---')
  }
  console.log(row)
}
