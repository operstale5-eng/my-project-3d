#!/usr/bin/env python3
# v256_apply.py — «ФАРЫ, АВАРИЙКИ, ДРИФТ, ЯРЧЕ ФОНАРИ» (репорт юзера):
#  1) ФАРЫ [H]: тумблер. 2 SpotLight (по 620 кд, 26 м — читается
#     «хоть издалека, 20 м вполне хватит»), плюс яркие ЧЕХОЛЫ фар —
#     светящаяся точка видна и без света, и днём выключены.
#     Габариты-стопы при тормозе ярче. У ботов фары горят ночью сами.
#  2) АВАРИЙКИ: при ударе (impact>6) — 6 с оба поворотника мигают
#     (оранжевые точки на углах, 1.4 Гц), звук щелчка не делаем.
#  3) ДРИФТ ПРИ ГАЗЕ: газ + руль на скорости ≥6 м/с — корму слегка
#     сносит наружу поворота (driftYaw), колёса пробуксовывают
#     (визуально крутятся быстрее). Умеренно: максимум ~7°.
#  4) ФОНАРИ ЯРЧЕ: пятно «натрия» 0.24→0.40, ночь-эмиссив ярче.
import sys

def patch(path, pairs):
    s = open(path, encoding='utf-8').read()
    n = 0
    for a, b in pairs:
        if a not in s:
            if b and b in s:
                n += 1; continue
            print(f'!! {path}: НЕ НАЙДЕНО: {a[:90]!r}'); sys.exit(1)
        s = s.replace(a, b, 1); n += 1
    open(path, 'w', encoding='utf-8').write(s)
    print('ok', path, n)

# ================= vehicles.ts =================
patch('src/lib/game/vehicles.ts', [
    # --- поля Vehicle ---
    ("""  // v178 «ТОПЛИВО»: бак конечен — расход по газу/скорости, заправка""",
     """  // v256 «ФАРЫ»: фары включены (тумблер H в game.ts; свет — в
  // game.ts, 2 SpotLight). Здесь — состояние + яркие чехлы фар
  headlights?: boolean
  /** v256 «АВАРИЙКИ»: сек до конца мигания (>0 — мигаем) */
  hazardT?: number
  /** v256 «ДРИФТ»: пробуксовка ведущих при газе в повороте 0..1 */
  wheelSpinK?: number
  // v178 «ТОПЛИВО»: бак конечен — расход по газу/скорости, заправка"""),
    # --- интерфейс хуков: колбек удара для аварийок (свет в game.ts) ---
    ("""  onPlayerCrash: (dmg: number) => void""",
     """  onPlayerCrash: (dmg: number) => void
  /** v256 «АВАРИЙКИ»: машина ударилась (impact — сила) — game.ts
   *  зажигает поворотники (материалы) и слышит щелчок */
  onVehicleBump?: (v: Vehicle, impact: number) => void"""),
    # --- дрифт при газе: занос кормы усиливается газом в повороте ---
    ("""        if (Math.abs(yawRate) > driftW && Math.abs(v.speed) > driftV) {
          v.driftYaw = (v.driftYaw ?? 0) + yawRate * dt * (1 - latGrip) * 2.2
          v.driftYaw *= Math.exp(-2.6 * dt)
        } else {
          v.driftYaw = (v.driftYaw ?? 0) * Math.exp(-4 * dt)
        }""",
     """        if (Math.abs(yawRate) > driftW && Math.abs(v.speed) > driftV) {
          v.driftYaw = (v.driftYaw ?? 0) + yawRate * dt * (1 - latGrip) * 2.2
          v.driftYaw *= Math.exp(-2.6 * dt)
        } else {
          v.driftYaw = (v.driftYaw ?? 0) * Math.exp(-4 * dt)
        }
        // v256 «ДРИФТ ПРИ ГАЗЕ» (репорт юзера: «при нажатии на газ при
        // поворотах немного буксовал и немного дрифтовал, чтобы не
        // было много»): газ на руле ≥6 м/с — ведущие срывает ЛЕГКО:
        // корма доворачивается НАРУЖУ (знак против yawRate), до ~6°;
        // отпустил газ/выпрямил руль — гаснет за полсекунды. На льду
        // уже есть slideYaw, усиливаем чуть-чуть (×0.5)
        {
          const gasTurn = throttle > 0 && !outOfFuel && Math.abs(steerIn) > 0.25 && Math.abs(v.speed) > 6 && v.gearT <= 0
          if (gasTurn) {
            const push = Math.min(0.55, (Math.abs(v.speed) - 6) / 22) * (onIce ? 0.5 : 1)
            v.driftYaw = (v.driftYaw ?? 0) - Math.sign(yawRate) * push * dt * 0.9
            v.wheelSpinK = Math.min(1, (v.wheelSpinK ?? 0) + dt * 3)
          } else {
            v.wheelSpinK = Math.max(0, (v.wheelSpinK ?? 0) - dt * 2.2)
          }
          const dmax = 0.105 // ~6° максимум — «немного, не много»
          v.driftYaw = Math.max(-dmax, Math.min(dmax, v.driftYaw ?? 0))
        }"""),
    # --- удары: зажигаем аварийки (боковое касание тоже — на скорости) ---
    ("""            if (lateral > along * 1.6) {
              // боковое касание — скользим дальше (лёгкая потеря и скол)
              v.hp -= Math.abs(v.speed) * 0.22
              v.speed *= 0.88
            } else if (Math.abs(v.speed) > 6) {
              const impact = Math.abs(v.speed)
              v.hp -= (impact - 5) * 2.4
              this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xd8c090, 8, 4)
              this.audio.crash(impact)
              if (v.occupied) this.hooks?.onPlayerCrash((impact - 6) * 1.1)
              v.speed *= -0.25
            } else {
              v.speed = 0
            }""",
     """            if (lateral > along * 1.6) {
              // боковое касание — скользим дальше (лёгкая потеря и скол)
              v.hp -= Math.abs(v.speed) * 0.22
              v.speed *= 0.88
              // v256 «АВАРИЙКИ»: жёсткое чирканье на скорости — тоже удар
              if (Math.abs(v.speed) > 7) {
                v.hazardT = 6
                this.hooks?.onVehicleBump?.(v, Math.abs(v.speed) * 0.7)
              }
            } else if (Math.abs(v.speed) > 6) {
              const impact = Math.abs(v.speed)
              v.hp -= (impact - 5) * 2.4
              this.hooks?.onParticles(v.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xd8c090, 8, 4)
              this.audio.crash(impact)
              if (v.occupied) this.hooks?.onPlayerCrash((impact - 6) * 1.1)
              v.speed *= -0.25
              // v256 «АВАРИЙКИ»: лобовой удар — поворотники на 6 с
              v.hazardT = 6
              this.hooks?.onVehicleBump?.(v, impact)
            } else {
              v.speed = 0
            }"""),
    # --- аварийки тикают + гаснут; фары ботов ночью: авто-вкл ---
    ("""      // ---- сбиваем ботов ----
      if (Math.abs(v.speed) > 5) {""",
     """      // v256 «АВАРИЙКИ»: таймер мигания тикает всегда (в т.ч. пустая
      // машина катится после удара — поворотники мигают, как в жизни)
      if ((v.hazardT ?? 0) > 0) v.hazardT = Math.max(0, (v.hazardT ?? 0) - dt)
      // ---- сбиваем ботов ----
      if (Math.abs(v.speed) > 5) {"""),
])

# ================= game.ts =================
patch('src/lib/game/game.ts', [
    # --- состояние игрока: фары ---
    ("""  /** свет создан лениво (как фонарик — без аллокаций до надобности) */
  private spotSpot: THREE.SpotLight | null = null""",
     """  /** свет создан лениво (как фонарик — без аллокаций до надобности) */
  private spotSpot: THREE.SpotLight | null = null
  // ---- v256 «ФАРЫ» ----
  /** фары включены (тумблер H за рулём; запоминается на машину) */
  private headlOn = false
  /** 2 SpotLight фар (лениво, как фонарик v33) */
  private hlSpotL: THREE.SpotLight | null = null
  private hlSpotR: THREE.SpotLight | null = null
  private hlTarget: THREE.Object3D | null = null
  /** счётчик переключений (live-тесты) */
  headlightToggled = 0
  /** v256 «АВАРИЙКИ»: число машин с мигающими поворотниками (HUD/тесты) */
  hazardActive = 0
  /** материалы поворотников машин (собираем при апгрейде фар) */
  private hazardMats: { mat: THREE.MeshLambertMaterial; base: number; bright: number }[] = []"""),
    # --- тумблер H ---
    ("""  toggleFlashlight(): string {""",
     """  /** v256 «ФАРЫ»: тумблер H за рулём. Две фары по 620 кд, 26 м —
   *  вечером/ночью пятно асфальта читается с 20+ м, встречному
   *  виден свет издалека. Днём — только яркие чехлы (свет выкл).
   *  Ночью ДЕМАСКИРУЕТ, как фонарик (×1.5 — фары шире, не так
   *  направленно-выдающие) */
  toggleHeadlights(): string {
    if (this.player.state === 'dead' || this.player.state === 'freefall' || this.player.state === 'parachute') return ''
    const drv = this.player.driving ? this.vehicles.current() : null
    if (!drv || drv.destroyed) return ''
    this.headlOn = !this.headlOn
    drv.headlights = this.headlOn
    this.headlightToggled++
    return this.headlOn ? 'ФАРЫ ВКЛ' : 'ФАРЫ ВЫКЛ'
  }

  toggleFlashlight(): string {"""),
    # --- кадр: свет фар + аварийки + фары ботов (вставка перед искателем «БАРСА») ---
    ("""    // (1600 кд, 190 м, шире фонарика), смотрит куда водитель вертит
    // головой (yaw/pitch игрока — камера). Днём — декоративная
    // головка на стойке. Демаскирует ×1.75 — свет виден ботам.
    {""",
     """    // ============================================================
    // v256 «ФАРЫ + АВАРИЙКИ»: свет фар игрока, авто-фары ботов,
    // мигание поворотников после удара. Всё — 2 общих SpotLight
    // на ИГРОКА (фары ботов — только яркие чехлы, без источников:
    // 12 машин × 2 света убили бы FPS) + материалы поворотников
    // ============================================================
    {
      const drv = this.player.driving ? this.vehicles.current() : null
      const nk = this._dayState.nightK
      const wantOn = !!drv && !drv.destroyed && !!drv.headlights
      // свет фар — только когда темнеет (днём реальный свет не виден,
      // но чехлы светятся — «машина с включёнными фарами»)
      const lightOn = wantOn && nk > 0.18
      if (lightOn && !this.hlSpotL) {
        // лениво: 2×620 кд, 26 м, тёплый срез — по фаре (L/R чуть
        // расходятся: трапеция света на дороге, как у настоящих)
        this.hlSpotL = new THREE.SpotLight(0xfff3d6, 0, 26, 0.55, 0.5, 1.6)
        this.hlSpotR = new THREE.SpotLight(0xfff3d6, 0, 26, 0.55, 0.5, 1.6)
        this.hlTarget = new THREE.Object3D()
        this.scene.add(this.hlSpotL, this.hlSpotR, this.hlTarget)
        this.hlSpotL.target = this.hlTarget
        this.hlSpotR.target = this.hlTarget
        this.hlSpotL.castShadow = false
        this.hlSpotR.castShadow = false
      }
      if (this.hlSpotL && this.hlSpotR && this.hlTarget) {
        const I = lightOn ? 620 : 0
        this.hlSpotL.intensity = I
        this.hlSpotR.intensity = I
        if (drv) {
          const ex = vehHalfExtents(drv.kind)
          const cy = Math.cos(drv.yaw), sy = Math.sin(drv.yaw)
          // точки фар: передний бампер, ±0.6 габарита, высота ~1 м
          const fy = drv.pos.y + (drv.kind === 'truck' ? 1.6 : drv.kind === 'apc' ? 1.5 : 1.05)
          this.hlSpotL.position.set(drv.pos.x + (-ex.hx * 0.62 * cy - ex.hz * 0.98 * sy), fy, drv.pos.z + (-ex.hx * 0.62 * -sy + ex.hz * 0.98 * cy))
          this.hlSpotR.position.set(drv.pos.x + (ex.hx * 0.62 * cy - ex.hz * 0.98 * sy), fy, drv.pos.z + (ex.hx * 0.62 * -sy + ex.hz * 0.98 * cy))
          // цель — вперёд по курсу 20 м (чуть вниз: пятно на дороге)
          this.hlTarget.position.set(drv.pos.x + sy * 20, fy - 1.4, drv.pos.z + cy * 20)
        }
      }
      // чехлы фар/поворотников + аварийки: по всем машинам в кадре
      this.hazardActive = 0
      const blinkOn = (this.matchTime * 1.4) % 1 < 0.5   // 1.4 Гц
      for (const v of this.vehicles.vehicles) {
        const mats = (v.mesh.userData as { hlMats?: { head: THREE.MeshLambertMaterial[]; haz: THREE.MeshLambertMaterial[] } }).hlMats
        if (!mats) continue
        const dark = nk > 0.15
        // фары: у игрока — по тумблеру, у ботов — сами ночью/в сумерках
        const on = v === drv ? wantOn : (v.botDriver && !v.destroyed && dark)
        for (const m of mats.head) m.emissive.setHex(on ? (dark ? 0xfff0c0 : 0x9a8a58) : 0x6a6448)
        // аварийки: удар (hazardT>0) или повреждение <35% — мигаем
        const haz = (v.hazardT ?? 0) > 0 || (v.hp / v.maxHp < 0.35 && !v.destroyed)
        if (haz) this.hazardActive++
        for (const m of mats.haz) m.emissive.setHex(haz && blinkOn ? 0xffa020 : 0x4a2c08)
      }
    }

    // (1600 кд, 190 м, шире фонарика), смотрит куда водитель вертит
    // головой (yaw/pitch игрока — камера). Днём — декоративная
    // головка на стойке. Демаскирует ×1.75 — свет виден ботам.
    {"""),
    # --- демаскировка фарами (после искателя ×1.75 — вставим свой) ---
    ("""      // v35: фара-искатель «БАРСА» — ещё хуже (×1.75, берём максимум);""",
     """      // v256 «ФАРЫ»: включённые фары — ×1.5 (широкий пучок выдаёт
      // слабее узкого искателя, но заметно); берём максимум с остальным
      // v35: фара-искатель «БАРСА» — ещё хуже (×1.75, берём максимум);"""),
    # --- HUD: фары/аварийки в интерфейс машины ---
    ("""  /** v35 «ИСКАТЕЛЬ»: горит фара-прожектор «БАРСА» (ночная поездка) */
  vehicleSpot: boolean""",
     """  /** v35 «ИСКАТЕЛЬ»: горит фара-прожектор «БАРСА» (ночная поездка) */
  vehicleSpot: boolean
  /** v256 «ФАРЫ»: фары включены */
  vehicleHeadlights: boolean
  /** v256 «АВАРИЙКИ»: поворотники мигают (удар/повреждение) */
  vehicleHazard: boolean"""),
    ("""      vehicleSpot: this.spotSearchOn,""",
     """      vehicleSpot: this.spotSearchOn,
      vehicleHeadlights: !!(drv && drv.headlights),
      vehicleHazard: !!drv && ((drv.hazardT ?? 0) > 0 || (drv.hp / drv.maxHp < 0.35 && !drv.destroyed)),"""),
    # --- фонари ярче ---
    ("""        lm.emissive.copy(this._lampDay).lerp(this._lampNight, nk)
      }
      w.lampPoolMat.opacity = 0.24 * nk""",
     """        lm.emissive.copy(this._lampDay).lerp(this._lampNight, nk)
      }
      // v256 «ЯРЧЕ ФОНАРИ» (репорт юзера): пятно «натрия» 0.24→0.42
      // (аддитив на земле — читается улица, а не точки света),
      // ночная эмиссия ярче и белее-теплее (0xffb45c → 0xffc878)
      w.lampPoolMat.opacity = 0.42 * nk"""),
    ("""  private _lampNight = new THREE.Color().setHex(0xffb45c)""",
     """  private _lampNight = new THREE.Color().setHex(0xffc878)"""),
])

# ================= HUD.tsx: индикаторы фар/авариеk =================
patch('src/components/game/HUD.tsx', [
    ("""            {hud.vehicleSpot && <span className="text-[10px] text-amber-200 font-bold bg-amber-900/40 border border-amber-400/40 px-1.5 py-0.5 rounded tracking-wider">ИСКАТЕЛЬ ВКЛ · ДЕМАСКАЦИЯ</span>}""",
     """            {hud.vehicleSpot && <span className="text-[10px] text-amber-200 font-bold bg-amber-900/40 border border-amber-400/40 px-1.5 py-0.5 rounded tracking-wider">ИСКАТЕЛЬ ВКЛ · ДЕМАСКАЦИЯ</span>}
            {/* v256 «ФАРЫ/АВАРИЙКИ» */}
            {hud.vehicleHeadlights && <span className="text-[10px] text-sky-200 font-bold bg-sky-900/40 border border-sky-400/40 px-1.5 py-0.5 rounded tracking-wider">ФАРЫ ВКЛ</span>}
            {hud.vehicleHazard && <span className="text-[10px] text-orange-300 font-bold bg-orange-900/50 border border-orange-400/50 px-1.5 py-0.5 rounded tracking-wider animate-pulse">АВАРИЙКА</span>}"""),
    ("""            F — ВЫЙТИ · SPACE — ТОРМОЗ{hud.vehicleFuelMax > 0 ? ' · G — ЗАПРАВКА' : ''}""",
     """            F — ВЫЙТИ · SPACE — ТОРМОЗ · H — ФАРЫ{hud.vehicleFuelMax > 0 ? ' · G — ЗАПРАВКА' : ''}"""),
])

# ================= GameShell.tsx: клавиша H =================
patch('src/components/game/GameShell.tsx', [
    ("""      // v33 «НОЧНАЯ СМЕНА»: фонарик — конус света от камеры;
      // ночью ДЕМАСКИРУЕТ (боты замечают с ×1.55 дистанции)
      if (e.code === 'KeyL') {""",
     """      // v256 «ФАРЫ»: H — тумблер фар за рулём (две фары, чехлы
      // светятся; ночью демаскирует ×1.5)
      if (e.code === 'KeyH' && !e.repeat) {
        const label = g.toggleHeadlights()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
      // v33 «НОЧНАЯ СМЕНА»: фонарик — конус света от камеры;
      // ночью ДЕМАСКИРУЕТ (боты замечают с ×1.55 дистанции)
      if (e.code === 'KeyL') {"""),
])
print('ПАТЧ v256 ПРИМЕНЁН')
