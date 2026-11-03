// v26: проверка прямой видимости купола обсерватории с земли.
// Считаем профиль рельефа вдоль лучей от наблюдателя к куполу
// и находим, где земля перерезает линию взгляда.
import { terrainHeight } from '../src/lib/game/world'
import { OBSERVATORY } from '../src/lib/game/world'

const O = OBSERVATORY
const domeTopY = O.baseH + O.domeH + O.domeR      // ~28.7
const domeBaseY = O.baseH + O.domeH               // 21.7 (галерея)
const EYE = 1.6

// 8 направлений наблюдателя на расстоянии D от обсерватории
for (const D of [100, 150, 200, 300]) {
  console.log(`\n=== Наблюдатель в ${D} м, глаз на земле+${EYE} м ===`)
  for (let k = 0; k < 8; k++) {
    const az = k / 8 * Math.PI * 2
    const px = O.x + Math.cos(az) * D
    const pz = O.z + Math.sin(az) * D
    const py = terrainHeight(px, pz) + EYE
    // луч к верхней точке купола (не к центру — к краю в сторону зрителя чуть выше)
    // для простоты: к точке купола на высоте domeBaseY + 2 (видимая «шапка»)
    const targetY = domeBaseY + 3
    let worst = 0, worstAt = 0
    // идём от наблюдателя к r=9 от центра (край купола)
    const steps = 60
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      // точка на луче
      const lx = px + (O.x - px) * t
      const lz = pz + (O.z - pz) * t
      const ly = py + (targetY - py) * t
      const ground = terrainHeight(lx, lz)
      if (ground - ly > worst) { worst = ground - ly; worstAt = Math.hypot(lx - px, lz - pz) }
    }
    const visible = worst < 0.5
    console.log(`  азимут ${(az * 180 / Math.PI).toFixed(0)}°: земля=${terrainHeight(px, pz).toFixed(1)} глаз=${py.toFixed(1)} цель=${targetY.toFixed(1)} -> ${visible ? 'ВИДНО' : 'ЗАКРЫТО'} (худший блок ${worst.toFixed(1)} м на ${worstAt.toFixed(0)} м от зрителя)`)
  }
}
