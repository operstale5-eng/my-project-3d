// Печать координат мостов для телепорта в браузерных проверках
import { detectBridges, BRIDGES } from '../src/lib/game/bridges'

detectBridges()
for (const b of BRIDGES) {
  const midS = b.len / 2
  const deckMidY = b.nodes[Math.floor(b.nodes.length / 2)]
  console.log(
    `${b.name} [${b.route}] len=${b.len.toFixed(0)}м deckY≈${deckMidY.toFixed(1)} ` +
    `start=(${b.x0.toFixed(0)},${b.z0.toFixed(0)}) mid=(${(b.x0 + b.ux * midS).toFixed(0)},${(b.z0 + b.uz * midS).toFixed(0)}) ` +
    `end=(${b.x1.toFixed(0)},${b.z1.toFixed(0)})`,
  )
}
