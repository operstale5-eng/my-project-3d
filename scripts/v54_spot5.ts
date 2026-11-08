import { terrainHeight } from '../src/lib/game/world'
console.log('Окрестности (60,340): высоты')
for (let z = 260; z <= 420; z += 20) {
  let row = `z=${z}  `
  for (let x = -80; x <= 240; x += 20) {
    const h = terrainHeight(x, z)
    row += h < 0.2 ? '~~  ' : (h < 3 ? `${h.toFixed(0)}. ` : `${h.toFixed(0)}  `)
  }
  console.log(row + `   x: -80..240 шаг 20`)
}
