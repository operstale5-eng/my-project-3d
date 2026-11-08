import { terrainHeight } from '../src/lib/game/world'
console.log('=== долина к северу от дамбы (z 0..210, x -210..-50, шаг 10) ===')
for (let z = 210; z >= 0; z -= 10) {
  let r = `z${String(z).padStart(3)} `
  for (let x = -210; x <= -50; x += 10) r += terrainHeight(x, z).toFixed(0).padStart(4)
  console.log(r)
}
console.log('\n=== связность рукава на запад/юг (x -520..-180, z 480..640, шаг 20) ===')
for (let z = 640; z >= 480; z -= 20) {
  let r = `z${String(z).padStart(3)} `
  for (let x = -520; x <= -180; x += 20) r += (terrainHeight(x, z) < 0.15 ? '~' : '.')
  console.log(r)
}
