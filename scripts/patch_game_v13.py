#!/usr/bin/env python3
# v13: ОСТАВШИЕСЯ правки game.ts (часть уже применена)
P = 'src/lib/game/game.ts'
src = open(P, encoding='utf-8').read()
count = 0

def rep(old, new):
    global src, count
    assert old in src, 'NOT FOUND: ' + old[:80]
    src = src.replace(old, new, 1)
    count += 1

# 1) explosion: сигнатура + честные подписи киллера
rep("  private explosion(at: THREE.Vector3, radius: number, maxDmg: number, fromPlayer: boolean, weaponLabel = 'ГРАНАТА') {",
    "  private explosion(at: THREE.Vector3, radius: number, maxDmg: number, fromPlayer: boolean, weaponLabel = 'ГРАНАТА', killerName?: string) {")

rep("""      this.player.takeDamage(dmg, false)
      if (this.player.hp <= 0 && this.phase !== 'over') {
        this.playerKiller = fromPlayer ? (weaponLabel === 'ГРАНАТА' ? 'ВЫ (граната)' : 'ВЫ (машина)') : weaponLabel === 'ГРАНАТА' ? 'БОМБАРДИРОВКА' : 'ВЗРЫВ МАШИНЫ'
        this.endMatch(false)
      }""",
    """      this.player.takeDamage(dmg, false)
      if (this.player.hp <= 0 && this.phase !== 'over') {
        // v13: честная подпись (граната бота → имя бота) + запись в килл-фид
        this.playerKiller = fromPlayer
          ? (weaponLabel === 'ГРАНАТА' ? 'ВЫ (граната)' : 'ВЫ (машина)')
          : (killerName ?? (weaponLabel === 'ГРАНАТА' ? 'БОМБАРДИРОВКА' : 'ВЗРЫВ МАШИНЫ'))
        this.callbacks.onKillFeed?.({ killer: this.playerKiller, victim: 'ВЫ', weapon: weaponLabel, t: performance.now() })
        this.endMatch(false)
      }""")

rep("""        const res = this.bots.damageBot(b, dmg, false, fromPlayer ? 'ВЫ' : 'БОМБАРДИРОВКА')
        if (fromPlayer) this.player.stats.damage += res.actual
        if (res.killed && fromPlayer) {
          this.player.stats.kills++
          audio.killBeep()
          this.callbacks.onKillFeed?.({ killer: 'ВЫ', victim: b.name, weapon: weaponLabel, t: performance.now() })
          this.checkMatchEnd()
        }""",
    """        const res = this.bots.damageBot(b, dmg, false, fromPlayer ? 'ВЫ' : (killerName ?? 'БОМБАРДИРОВКА'))
        if (fromPlayer) this.player.stats.damage += res.actual
        if (res.killed) {
          if (fromPlayer) {
            this.player.stats.kills++
            audio.killBeep()
          }
          this.callbacks.onKillFeed?.({ killer: fromPlayer ? 'ВЫ' : (killerName ?? 'БОМБАРДИРОВКА'), victim: b.name, weapon: weaponLabel, t: performance.now() })
          this.checkMatchEnd()
        }""")

# 2) взрыв гранаты бота — с именем метателя
rep("""        } else {
          this.explosion(g.mesh.position.clone(), 9, 105, g.fromPlayer)
        }""",
    """        } else {
          this.explosion(g.mesh.position.clone(), 9, 105, g.fromPlayer, 'ГРАНАТА', g.thrower)
        }""")

# 3) throwFlash + detonateFlash (перед igniteFire)
rep("""  // разжать огненную зону
  // v12 БАГФИКС: молотов горит там, где разбился — на ПАЛУБЕ моста""",
    """  // ------------------------------------------------------------
  // v13 «ЗАРЯ»: светошумовая граната
  // ------------------------------------------------------------
  throwFlash() {
    if (this.player.inv.flashes <= 0 || this.player.state !== 'ground' || this.player.driving) return
    this.player.inv.flashes--
    const dir = this.player.lookDir()
    const origin = this.player.eyePos().addScaledVector(dir, 0.6)
    // жестяная банка с жёлтой маркировкой
    const g = new THREE.Group()
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10),
      new THREE.MeshLambertMaterial({ color: 0x9aa2ac }),
    )
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.057, 0.057, 0.045, 10),
      new THREE.MeshLambertMaterial({ color: 0xd8b02a }),
    )
    band.position.y = 0.02
    g.add(can, band)
    g.position.copy(origin)
    this.scene.add(g)
    this.grenades.push({
      mesh: g as unknown as THREE.Mesh,
      vel: dir.clone().multiplyScalar(18).add(new THREE.Vector3(0, 3.4, 0)),
      fuse: 2.1,
      fromPlayer: true,
      flash: true,
    })
    audio.molotovThrow()
  }

  /** Детонация «ЗАРЯ»: белая вспышка + хлопок; ослепление игрока и ботов */
  private detonateFlash(at: THREE.Vector3) {
    this.effects.flashBang(at)
    audio.flashBang(at.distanceTo(this.player.eyePos()))
    this.spawnParticles(at, 0xffffff, 6, 5)
    // --- игрок: ослепление зависит от дистанции и угла взгляда ---
    const eye = this.player.eyePos()
    const d = eye.distanceTo(at)
    if (d < 22 && this.player.state === 'ground') {
      const dirTo = at.clone().sub(eye)
      if (dirTo.lengthSq() > 0.01) {
        dirTo.normalize()
        const facing = Math.max(0, dirTo.dot(this.player.lookDir())) // спиной не слепит
        const power = (1 - d / 22) * (0.3 + 0.7 * facing)
        if (power > 0.1) {
          // вспышка рядом и в лицо → «белым бело» до ~3.8 с
          this.playerFlashT = 1.0 + 2.8 * power
          this.playerFlashPower = Math.max(this.playerFlashPower, power)
        }
      }
    }
    // --- боты: теряют цель и «жмурятся» ---
    this.bots.blindNear(at, 16)
  }

  // разжать огненную зону
  // v12 БАГФИКС: молотов горит там, где разбился — на ПАЛУБЕ моста""")

# 4) updateGrenades: срабатывание флешки
rep("""      if (g.fuse <= 0) {
        if (g.molotov) {
          this.igniteFire(g.mesh.position.clone())
        } else if (g.smoke) {
          this.detonateSmoke(g.mesh.position.clone())
        } else {""",
    """      if (g.fuse <= 0) {
        if (g.molotov) {
          this.igniteFire(g.mesh.position.clone())
        } else if (g.smoke) {
          this.detonateSmoke(g.mesh.position.clone())
        } else if (g.flash) {
          this.detonateFlash(g.mesh.position.clone())
        } else {""")

# 5) update(): таяние ослепления + утопление в машине
rep("""    // ---- двери + транспорт (синхронизирует игрока за рулём) ----
    updateDoors(dt)
    this.vehicles.update(dt, this.player, this.bots.bots)""",
    """    // ---- двери + транспорт (синхронизирует игрока за рулём) ----
    updateDoors(dt)
    this.vehicles.update(dt, this.player, this.bots.bots)

    // v13 «ЗАРЯ»: зрение восстанавливается постепенно
    if (this.playerFlashT > 0) {
      this.playerFlashT = Math.max(0, this.playerFlashT - dt)
      if (this.playerFlashT <= 0) this.playerFlashPower = 0
    }
    // v13 БАГФИКС «джип-подлодка»: утонувшая машина заливается водой
    const drvNow = this.vehicles.current()
    if (drvNow && drvNow.kind !== 'boat' && drvNow.pos.y < -0.75 && this.player.state === 'ground') {
      this.player.takeDamage(14 * dt, false)
      if (this.player.hp <= 0 && this.phase !== 'over') {
        this.playerKiller = 'ВОДА (МАШИНА УТОНУЛА)'
        this.endMatch(false)
      }
    }""")

# 6) hudState: новые поля
rep("""      smokes: this.player.inv.smokes,
      molotovs: this.player.inv.molotovs,""",
    """      smokes: this.player.inv.smokes,
      molotovs: this.player.inv.molotovs,
      flashes: this.player.inv.flashes,
      flashT: this.playerFlashT,
      flashPower: this.playerFlashPower,""")

# 7) interactLabel: катер — честное имя (БАГФИКС: показывал «БАГГИ»)
rep("""    const v = this.vehicles.nearest(this.player.pos, 3.4)
    if (v) return `СЕСТЬ: ${v.kind === 'jeep' ? 'ДЖИП' : 'БАГГИ'}`""",
    """    const v = this.vehicles.nearest(this.player.pos, 3.4)
    if (v) return `СЕСТЬ: ${v.kind === 'boat' ? 'КАТЕР «СТРИЖ»' : v.kind === 'jeep' ? 'ДЖИП «ТАЙГА»' : 'БАГГИ «ШИЛО»'}`""")

open(P, 'w', encoding='utf-8').write(src)
print(f'OK: {count} правок применено к game.ts')
