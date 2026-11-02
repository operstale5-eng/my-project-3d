#!/usr/bin/env python3
# v13: боты — ослепление «ЗАРЕЙ», гранаты, укрытие-машины, новые стволы
P = 'src/lib/game/bots.ts'
src = open(P, encoding='utf-8').read()
count = 0

def rep(old, new):
    global src, count
    assert old in src, 'NOT FOUND: ' + old[:90]
    src = src.replace(old, new, 1)
    count += 1

# 0) импорт транспорта (OBB-луч для укрытий)
rep("""import { terrainHeight, groundHeight, bridgeAt, resolveCollisions, autoOpenDoorsNear, raycastColliders } from './world'
import type { Collider } from './world'""",
    """import { terrainHeight, groundHeight, bridgeAt, resolveCollisions, autoOpenDoorsNear, raycastColliders } from './world'
import type { Collider } from './world'
import { raycastVehicle } from './vehicles'
import type { Vehicle } from './vehicles'""")

# 1) поля бота
rep("""  healT: number              // лечение аптечкой (сек); >0 — стоит на месте
  stepDist: number           // пройдено с последнего шага (для звука)
}""",
    """  healT: number              // лечение аптечкой (сек); >0 — стоит на месте
  stepDist: number           // пройдено с последнего шага (для звука)
  blindT: number             // v13 «ЗАРЯ»: ослеплён — не видит и не стреляет
  grenades: number           // v13: гранаты в кармане (1-2 у части ботов)
  grenadeCd: number          // v13: кулдаун броска гранаты
}""")

# 2) поля менеджера
rep("""  onKillFeed?: (killer: string, victim: string, weapon: string) => void
  onBotDeath?: (bot: Bot, killer: string) => void
  onPlayerDamaged?: (damage: number, fromDir: number, attacker: string, weaponId: string, headshot: boolean) => void""",
    """  onKillFeed?: (killer: string, victim: string, weapon: string) => void
  onBotDeath?: (bot: Bot, killer: string) => void
  onPlayerDamaged?: (damage: number, fromDir: number, attacker: string, weaponId: string, headshot: boolean) => void
  /** v13: бот решился бросить гранату (в последнюю известную позицию цели) */
  onBotGrenade?: (bot: Bot, targetPos: THREE.Vector3) => void
  /** v13: пуля бота попала в машину — урон технике через менеджер */
  damageVehicle?: (v: Vehicle, dmg: number) => void
  /** v13: список транспорта (укрытия для линии огня ботов) */
  vehicles: Vehicle[] = []""")

# 3) инициализация полей бота + новый пул оружия
rep("""      const weaponPool = ['p92', 's686', 'uzi', 'ump', 'akm', 'm416', 'sks', 'kar98', 'rpk', 'vss']
      const wq = rand()
      const weaponId = wq < 0.25 ? weaponPool[Math.floor(rand() * 3)] :
        wq < 0.72 ? weaponPool[3 + Math.floor(rand() * 3)] :
          wq < 0.9 ? weaponPool[6 + Math.floor(rand() * 2)] :
            weaponPool[8 + Math.floor(rand() * 2)]""",
    """      // v13: + С-1897 «ПОЛЕВОЙ» и «ВОРОН» .45
      const weaponPool = ['p92', 's686', 'uzi', 'voron', 'ump', 'akm', 'm416', 's1897', 'sks', 'kar98', 'rpk', 'vss']
      const wq = rand()
      const weaponId = wq < 0.25 ? weaponPool[Math.floor(rand() * 4)] :
        wq < 0.72 ? weaponPool[4 + Math.floor(rand() * 4)] :
          wq < 0.9 ? weaponPool[8 + Math.floor(rand() * 2)] :
            weaponPool[10 + Math.floor(rand() * 2)]""")

rep("""        lastSeenPos: new THREE.Vector3(),
        noLosT: 0,
        healT: 0,
        stepDist: 0,
      }""",
    """        lastSeenPos: new THREE.Vector3(),
        noLosT: 0,
        healT: 0,
        stepDist: 0,
        blindT: 0,
        grenades: rand() < 0.5 ? (rand() < 0.3 ? 2 : 1) : 0,
        grenadeCd: 20 + rand() * 35,
      }""")

# 4) updateGround: тик ослепления и кулдауна гранат
rep("""  private updateGround(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    // боты сами открывают двери на пути""",
    """  private updateGround(
    bot: Bot,
    dt: number,
    playerDamageFn: (dmg: number, dir: number, attacker: string, weaponId: string, headshot: boolean) => void,
  ) {
    // v13 «ЗАРЯ»: ослеплённый бот «жмурится» — не воюет и мечется
    if (bot.blindT > 0) {
      bot.blindT -= dt
      bot.speedNow = 0
      // крутится на месте, «трёт глаза»
      bot.yaw += dt * 1.6 * (bot.legsPhase > 3 ? 1 : -1)
      if (bot.blindT <= 0) {
        // отошёл — цель потеряна, идём проверять последнюю точку
        bot.target = null
        if (bot.state === 'combat') { bot.state = 'roam'; bot.stateTimer = 10 }
      }
      return
    }
    bot.grenadeCd -= dt
    // боты сами открывают двери на пути""")

# 5) combatLogic: не ищем цель и не стреляем, пока ослеплены; бросок гранаты; укрытие-машина
rep("""    // поиск цели (с кулдауном — дорогое LOS)
    bot.searchT -= dt
    if (bot.searchT <= 0 && (bot.target === null || bot.reactTimer <= -2)) {""",
    """    // поиск цели (с кулдауном — дорогое LOS); ослеплённый не видит никого
    bot.searchT -= dt
    if (bot.blindT <= 0 && bot.searchT <= 0 && (bot.target === null || bot.reactTimer <= -2)) {""")

rep("""      if (this.los(eyeBot, eyeTarget)) {
        bot.noLosT = 0
        bot.lastSeenPos.copy(targetPos)
      } else {""",
    """      if (this.los(eyeBot, eyeTarget)) {
        bot.noLosT = 0
        bot.lastSeenPos.copy(targetPos)
        // v13: граната — если цель за среднюю дистанцию и не уходит
        if (bot.grenades > 0 && bot.grenadeCd <= 0) {
          const gd = eyeBot.distanceTo(targetPos)
          if (gd > 7 && gd < 30) {
            bot.grenades--
            bot.grenadeCd = 22 + Math.random() * 24
            // бросок с разбросом ~4 м — как живой
            const toss = targetPos.clone().add(new THREE.Vector3(
              (Math.random() - 0.5) * 7, 0, (Math.random() - 0.5) * 7))
            this.onBotGrenade?.(bot, toss)
            return
          }
        }
      } else {""")

rep("""        const wallHit = raycastColliders(muzzle, shotDir, aimDist)
        if (wallHit && wallHit.dist < aimDist - 0.15) {
          // пуля застряла в стене: трассер до стены, урона нет
          this.spawnTracer(muzzle, wallHit.point)
          this.effects?.impact(wallHit.point, wallHit.normal, 'wall')
          return
        }
        this.spawnTracer(muzzle, aim)""",
    """        const wallHit = raycastColliders(muzzle, shotDir, aimDist)
        if (wallHit && wallHit.dist < aimDist - 0.15) {
          // пуля застряла в стене: трассер до стены, урона нет
          this.spawnTracer(muzzle, wallHit.point)
          this.effects?.impact(wallHit.point, wallHit.normal, 'wall')
          return
        }
        // v13 БАГФИКС: машина — честное укрытие и от ботов (раньше
        // пули ботов летели сквозь джип, за которым прятался игрок)
        for (const veh of this.vehicles) {
          if (veh.destroyed) continue
          const vt = raycastVehicle(veh, muzzle, shotDir)
          if (vt !== null && vt < aimDist) {
            const vPoint = muzzle.clone().addScaledVector(shotDir, vt)
            this.spawnTracer(muzzle, vPoint)
            this.effects?.impact(vPoint, shotDir.clone().negate(), 'metal')
            this.damageVehicle?.(veh, w.damage * 1.1)
            return
          }
        }
        this.spawnTracer(muzzle, aim)""")

# 6) метод ослепления
rep("""  // СЛУХ: громкий выстрел игрока привлекает ботов в радиусе.""",
    """  // ------------------------------------------------------------
  // v13 «ЗАРЯ»: ослепление ботов вспышкой
  // ------------------------------------------------------------
  blindNear(at: THREE.Vector3, radius: number) {
    for (const bot of this.bots) {
      if (!bot.alive) continue
      const d = Math.hypot(bot.pos.x - at.x, bot.pos.z - at.z)
      if (d > radius) continue
      // чем ближе — тем дольше «белым бело» (2..5 с)
      const power = 1 - d / radius
      bot.blindT = Math.max(bot.blindT, 1.8 + 3.2 * power)
      bot.aimTimer = Math.max(bot.aimTimer, bot.blindT)
      bot.burstLeft = 0
      // цель «потеряна» — после восстановления пойдут проверять
      bot.lastSeenPos.copy(bot.pos)
    }
  }

  // СЛУХ: громкий выстрел игрока привлекает ботов в радиусе.""")

open(P, 'w', encoding='utf-8').write(src)
print(f'OK: {count} правок применено к bots.ts')
