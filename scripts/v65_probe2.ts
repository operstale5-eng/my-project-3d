// v65_probe2.ts — детальная карта восточного края Железногорска:
// где кончается суша (равнина ~12 м внутри флаттена Ж-ска) и где
// безопасно поставить ВЫСОТКУ 24×14 + стройплощадку, не задев:
//  - здания Ж-ска (ядро radius 110 от (350,380))
//  - воду (восточный берег ~x 500+)
//  - трассы (Р-21/Р-4 концы у Ж-ска)
import { terrainHeight, isWater } from '../src/lib/game/world'

console.log('сетка h (вода помечена W):')
console.log('     x:  440   460   480   500   520   540   560')
for (const z of [340, 360, 380, 400, 420, 440, 460, 480]) {
  const row: string[] = []
  for (const x of [440, 460, 480, 500, 520, 540, 560]) {
    const h = terrainHeight(x, z)
    row.push(isWater(x, z) ? `${h.toFixed(0).padStart(4)}W` : h.toFixed(0).padStart(4, ' '))
  }
  console.log(`z=${String(z).padStart(4)}: ${row.join('  ')}`)
}

// запасы от центра Ж-ска для кандидатов
console.log('\nзапасы (расстояние от центра Ж-ска (350,380) и до воды):')
for (const [name, x, z] of [['A (480,420)', 480, 420], ['B (495,425)', 495, 425], ['C (470,430)', 470, 430], ['D (490,400)', 490, 400]] as [string, number, number][]) {
  const dZh = Math.hypot(x - 350, z - 380)
  // ближайшая вода на восток
  let waterE = 999
  for (let ex = x; ex < x + 120; ex += 2) if (isWater(ex, z)) { waterE = ex - x; break }
  let waterS = 999
  for (let ez = z; ez < z + 120; ez += 2) if (isWater(x, ez)) { waterS = ez - z; break }
  console.log(`${name}: от ядра Ж-ска ${dZh.toFixed(0)} м (ядро 110) | до воды: восток ${waterE} м, юг ${waterS} м | h=${terrainHeight(x, z).toFixed(1)}`)
}
