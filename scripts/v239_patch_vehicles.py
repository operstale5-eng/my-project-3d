#!/usr/bin/env python3
# v239 «ЗИМА»: физика машин — сцепление по ОПОРЕ (лёд 0.2 / снег 0.6),
# снос (вектор движения отстаёт от носа), колея на снегу, снег из-под
# колёс вместо пыли. Каждая замена проверяется на единственность.
import sys

P = 'src/lib/game/vehicles.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


# 1) импорт
rep("""import { terrainHeight, groundHeight, resolveCollisions, dynamicColliders, collidersNear, raycastColliders, TOWNS_LAYOUT, ROAD_LINKS, BOAT_SPOTS, waterSurfaceAt, ROWBOAT_SPOT, BUMP_SPOTS } from './world'
""", """import { terrainHeight, groundHeight, resolveCollisions, dynamicColliders, collidersNear, raycastColliders, TOWNS_LAYOUT, ROAD_LINKS, BOAT_SPOTS, waterSurfaceAt, ROWBOAT_SPOT, BUMP_SPOTS, iceTopAt } from './world'
// v239 «ЗИМА»: зимний режим — лёд/снег под колёсами
import { isWinter } from './winter'
""")

# 2) поля машины
rep("""  dirtK?: number
""", """  dirtK?: number
  // v239 «ЗИМА»: slideYaw — СНОС (рад): вектор движения отстаёт от
  //  носа на льду/снегу; prevYaw — курс в прошлом кадре; rutAcc —
  //  путь с последней печати колеи; snowT — таймер снега из-под колёс
  slideYaw?: number
  prevYaw?: number
  rutAcc?: number
  snowT?: number
""")

# 3) хук колеи
rep("""  onPlayerCrash: (dmg: number) => void
}
""", """  onPlayerCrash: (dmg: number) => void
  /** v239 «ЗИМА»: колея на снегу/льду — печать под колёсами машины;
   *  k — глубина отпечатка (снег 0.8, лёд 0.93 — едва заметный след) */
  onSnowTrack?: (v: Vehicle, k: number) => void
}
""")

# 4) сцепление по опоре
rep("""        const grip = this.roadGrip
        // v166 «АКВАПЛАНИРОВАНИЕ»: лужа под центром машины на
""", """        // v239 «ЗИМА»: сцепление по ОПОРЕ. Лёд (море, «ТИХОЕ», канал
        // ГЭС): 0.2 — руль почти не слушается, тормозной путь ×5,
        // разгон внатяг; рыхлый снег — 0.6. Летом и на палубе моста
        // (корпус выше льда) — как было
        const vIceTop = isWinter() ? iceTopAt(v.pos.x, v.pos.z) : null
        const onIce = vIceTop !== null && v.pos.y <= vIceTop + 0.5
        const inSnow = isWinter() && !onIce
        const grip = this.roadGrip * (onIce ? 0.2 : inSnow ? 0.6 : 1)
        // v166 «АКВАПЛАНИРОВАНИЕ»: лужа под центром машины на
""")

# 5) реверс на льду + вязкость снега
rep("""          if (v.speed > 0.4) v.speed -= 18 * dt
""", """          if (v.speed > 0.4) v.speed -= (onIce ? 7 : 18) * dt
""")
rep("""        v.speed = Math.max(v.kind === 'bike' ? -3.2 : -9, Math.min(v.maxSpeed, v.speed))
""", """        v.speed = Math.max(v.kind === 'bike' ? -3.2 : -9, Math.min(v.maxSpeed, v.speed))
        if (inSnow) v.speed *= Math.exp(-0.10 * dt)   // v239: рыхлый снег вязнет
""")

# 6) руль на льду
rep("""        v.yaw += v.steerReal * v.steerRate * sf * aquaK * dt
        const yawRateNow = v.steerReal * v.steerRate * sf
""", """        // v239 «ЗИМА»: на льду руль слабее (колёса скользят боком),
        // при торможении на льду — почти не рулит (колёса блокированы)
        const iceSteer = onIce ? (braking ? 0.3 : 0.72) : 1
        v.yaw += v.steerReal * v.steerRate * sf * aquaK * iceSteer * dt
        const yawRateNow = v.steerReal * v.steerRate * sf * iceSteer
""")
rep("""        const yawRate = v.steerReal * v.steerRate * sf
        if (Math.abs(yawRate) > 0.35 && Math.abs(v.speed) > 8) {
""", """        const yawRate = v.steerReal * v.steerRate * sf * iceSteer
        if (Math.abs(yawRate) > 0.35 && Math.abs(v.speed) > 8) {
""")

# 7) снос: вектор движения отстаёт от носа
rep("""        v.speed *= Math.exp(-Math.abs(v.driftYaw ?? 0) * 0.5 * dt)
        fwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
""", """        v.speed *= Math.exp(-Math.abs(v.driftYaw ?? 0) * 0.5 * dt)
        // v239 «ЗИМА»: СНОС — машина едет не туда, куда смотрит нос.
        // Поворот носа не сразу доворачивает вектор скорости: тот
        // «догоняет» нос с запаздыванием (лёд — 1.5 1/с, снег — 4),
        // боковое скольжение трёт скорость. Дальше fwd — ВЕКТОР
        // ДВИЖЕНИЯ (позиция, коллизии, уклон); нос — v.yaw
        if (isWinter()) {
          const dy = v.yaw - (v.prevYaw ?? v.yaw)
          v.slideYaw = (v.slideYaw ?? 0) - dy
          v.slideYaw *= Math.exp(-(onIce ? 1.5 : 4) * dt)
          if (Math.abs(v.slideYaw) < 0.002) v.slideYaw = 0
          v.speed *= Math.exp(-Math.abs(v.slideYaw) * (onIce ? 0.35 : 1.4) * dt)
          fwd.set(Math.sin(v.yaw + v.slideYaw), 0, Math.cos(v.yaw + v.slideYaw))
        } else {
          fwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
        }
        v.prevYaw = v.yaw
""")

# 8) колея + снег из-под колёс (после подтактов движения)
rep("""        // ---- уклон: в гору медленнее, под гору быстрее (мосты учтены; v12 — с высотой) ----
        const ahead = groundHeight(v.pos.x + fwd.x * 2.2, v.pos.z + fwd.z * 2.2, v.pos.y + 1.2)
""", """        // v239 «ЗИМА»: КОЛЕЯ — печать под колёсами каждые 0.8 м пути
        // (на снегу глубокая, на льду едва заметная); на скорости
        // из-под задних колёс летит снег
        if (isWinter() && Math.abs(v.speed) > 0.6) {
          v.rutAcc = (v.rutAcc ?? 0) + Math.abs(dist)
          if (v.rutAcc >= 0.8) {
            v.rutAcc = 0
            this.hooks?.onSnowTrack?.(v, onIce ? 0.93 : 0.8)
          }
          v.snowT = (v.snowT ?? 0) - dt
          if (v.snowT <= 0 && inSnow && Math.abs(v.speed) > 5) {
            v.snowT = 0.06
            const ex = vehHalfExtents(v.kind)
            const bx = v.pos.x - fwd.x * ex.hz * 0.62
            const bz = v.pos.z - fwd.z * ex.hz * 0.62
            const px = Math.cos(v.yaw), pz = -Math.sin(v.yaw)
            for (const sx of [-1, 1]) {
              this.hooks?.onParticles(new THREE.Vector3(bx + px * sx * ex.hx * 0.8, v.pos.y + 0.3, bz + pz * sx * ex.hx * 0.8), 0xf4f8ff, 2, Math.min(6, Math.abs(v.speed) * 0.3))
            }
          }
        }

        // ---- уклон: в гору медленнее, под гору быстрее (мосты учтены; v12 — с высотой) ----
        const ahead = groundHeight(v.pos.x + fwd.x * 2.2, v.pos.z + fwd.z * 2.2, v.pos.y + 1.2)
""")

# 9) пыль из-под колёс зимой — снег (белый), не дорожная пыль
rep("""                wet ? 0xcfdbe2 : 0x9a8a70, 2, wet ? 2.1 : 1.4)
""", """                isWinter() ? 0xf4f8ff : wet ? 0xcfdbe2 : 0x9a8a70, 2, isWinter() ? 2.0 : wet ? 2.1 : 1.4)
""")

open(P, 'w', encoding='utf-8').write(s)
print('vehicles.ts: зимняя физика внесена')
