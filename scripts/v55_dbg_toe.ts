import { terrainHeight } from '../src/lib/game/world'
for (const z of [206, 207, 208, 209, 210, 211, 212, 214]) {
  console.log(`z=${z}: x-131=${terrainHeight(-131, z).toFixed(2)} x-119=${terrainHeight(-119, z).toFixed(2)} x-125=${terrainHeight(-125, z).toFixed(2)}`)
}
