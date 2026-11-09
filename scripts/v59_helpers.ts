// v59: helper для юнит-тестов — копия логики snapToDryLand из zone.ts
// (zone.ts нельзя инстанцировать без THREE-сцены; функция чистая)
import { waterSurfaceAt, terrainHeight } from '../src/lib/game/world'

export function snapToDryLand(x: number, z: number): { x: number; z: number } | null {
  let px = x, pz = z
  for (let r = 0; r <= 750; r += 15) {
    if (waterSurfaceAt(px, pz) === null && terrainHeight(px, pz) > 0.6) return { x: px, z: pz }
    const d = Math.hypot(px, pz) || 1
    px -= px / d * 15
    pz -= pz / d * 15
  }
  return null
}
