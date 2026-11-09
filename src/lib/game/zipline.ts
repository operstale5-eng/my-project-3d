// ============================================================
// v52 «СТРЕЛА»: ТРОСОВЫЙ СПУСК — вторая «летящая» достопримечательность
// острова (после «ИКАРА» v51). От смотровой башни МЕТЕОСТАНЦИИ
// «ВЕЕР» (высшая точка, палуба +6 м) по стальному тросу с лёгким
// провисом — вниз на поле у ЛУГОВОГО: 141 м, уклон 10.5%.
//
// Физика аркадная, но честная по энергии: ускорение — проекция
// g на локальный наклон троса (провис делает старт резвее
// середины) + постоянный подтяг 1.9 м/с² (пологая середина не
// должна «висеть»), торможение — v-гейт по остатку пути
// (v ≤ √(2·a_торм·s_ост)): финиш всегда мягкий, без тарана.
//
// Управление (руки на тележке — driving=true, без стрельбы):
//   [F] на башне — зацепиться и ехать · [F] в пути — СПРЫГНУТЬ
//   (freefall < 85 м — купол сам, как с колеса v45)
// Высота старта 32.5 м → ноги проходят над лугом на 2–7 м:
// «полёт» над травой. Посадка — сама у финишных столбов.
// ============================================================

import * as THREE from 'three'
import { ZIPLINE, floorHeight } from './world'
import type { PlayerController } from './player'
import { GameAudio } from './audio'

const ZIP = {
  /** локальный наклон троса (численно, с провисом) */
  slopeEps: 0.008,
  /** аркадный подтяг — на пологой середине (м/с²) */
  push: 1.9,
  vMax: 19,
  /** тормозной v-гейт: v ≤ √(2·a·остаток пути) */
  brakeA: 4.2,
  brakeFrom: 0.80,
  /** ноги пилота ниже точки троса */
  hangH: 1.45,
  /** старт с башни — какой близостью берём (XZ) */
  boardR: 2.4,
  boardDy: 2.0,
  /** спрыгивание разрешено не раньше/не позже */
  jumpMin: 0.04,
  jumpMax: 0.82,
}

export class ZiplineSystem {
  riding = false
  private t = 0            // 0..1 вдоль трассы
  private v = 0            // м/с вдоль троса
  private yaw = 0          // курс трассы (на B)
  private L = 0            // горизонтальная длина
  private trolley: THREE.Group
  private audio: GameAudio
  private _p = new THREE.Vector3()
  private _dir = new THREE.Vector3()

  constructor(scene: THREE.Scene, hi: boolean, audio: GameAudio) {
    this.audio = audio
    this.L = Math.hypot(ZIPLINE.bx - ZIPLINE.ax, ZIPLINE.bz - ZIPLINE.az)
    this.yaw = Math.atan2(ZIPLINE.bx - ZIPLINE.ax, ZIPLINE.bz - ZIPLINE.az)
    // ---- тележка: ролик + скоба + рукоять (видна только в езде) ----
    const g = new THREE.Group()
    const steel = new THREE.MeshLambertMaterial({ color: 0x8a9096 })
    const dark = new THREE.MeshLambertMaterial({ color: 0x2c3136 })
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5c38 })
    const box = new THREE.BoxGeometry(1, 1, 1)
    // ролики над тросом (трос r 0.035 — ролик прижимается сверху)
    for (const x of [-0.09, 0.09]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), steel)
      roller.rotation.z = Math.PI / 2
      roller.position.set(x, -0.02, 0)
      g.add(roller)
    }
    // скоба-подвес вниз к рукояти
    const link = new THREE.Mesh(box, steel)
    link.scale.set(0.045, 0.5, 0.045)
    link.position.set(0, -0.28, 0)
    g.add(link)
    // Т-рукоять на уровне рук
    const bar = new THREE.Mesh(box, wood)
    bar.scale.set(0.46, 0.06, 0.06)
    bar.position.set(0, -0.55, 0)
    g.add(bar)
    const bar2 = new THREE.Mesh(box, wood)
    bar2.scale.set(0.06, 0.22, 0.06)
    bar2.position.set(0, -0.66, 0)
    g.add(bar2)
    // тросогаситель-«морковка» на скобе (красный конус)
    const damper = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 8),
      new THREE.MeshLambertMaterial({ color: 0xc03028 }))
    damper.rotation.x = Math.PI
    damper.position.set(0, -0.13, 0.1)
    g.add(damper)
    g.visible = false
    scene.add(g)
    this.trolley = g
    void hi
  }

  /** точка троса в параметре t (совпадает с визуалом world.ts) */
  cablePoint(t: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(
      ZIPLINE.ax + (ZIPLINE.bx - ZIPLINE.ax) * t,
      ZIPLINE.ay + (ZIPLINE.by - ZIPLINE.ay) * t - ZIPLINE.sag * Math.sin(Math.PI * t),
      ZIPLINE.az + (ZIPLINE.bz - ZIPLINE.az) * t,
    )
    return out
  }

  get speed(): number { return this.v }
  /** до финиша, м */
  get toEnd(): number { return (1 - this.t) * this.L }
  get progress(): number { return this.t }

  /** можно ли зацепиться: у стартовой площадки башни */
  boardable(pos: THREE.Vector3): boolean {
    if (this.riding) return false
    const d2 = (ZIPLINE.ax - pos.x) ** 2 + (ZIPLINE.az - pos.z) ** 2
    if (d2 > ZIP.boardR * ZIP.boardR) return false
    return Math.abs(ZIPLINE.ay - pos.y) < ZIP.boardDy
  }

  board(player: PlayerController): string {
    this.riding = true
    this.t = 0
    this.v = 0
    player.driving = true
    player.cancelActions()
    // VLM-урок v52: висим ПОД тросом — глаза ниже троса (crouch):
    // кабель виден сверху кадра, рукоять тележки — по центру
    player.crouched = true
    this.syncPlayer(player)
    this.trolley.visible = true
    this.audio.turretMount()
    return 'ТРОС «СТРЕЛА»: ПОЕХАЛИ! · [F] — СПРЫГНУТЬ (ПАРАШЮТ)'
  }

  /** F: спрыгнуть в полёте / разминка на старте / выход на финише */
  exit(player: PlayerController): string {
    if (!this.riding) return ''
    // ранний сход — обратно на палубу башни
    if (this.t < ZIP.jumpMin) {
      this.detach(player)
      this.cablePoint(0, this._p)
      player.pos.set(this._p.x, ZIPLINE.ay + 0.02, this._p.z)
      player.setState('ground')
      player.grounded = true
      player.vel.set(0, 0, 0)
      return 'СЛЕЗЛИ С ТРОСА'
    }
    // прыжок в пути — свободное падение (купол < 85 м сам, v45)
    // v54 БАГФИКС «F в хвосте = телепорт»: нажатие F при t 0.82–0.998
    // вызывало arrive() — мгновенный перенос к финишу (до ~25 м
    // скачок позиции/высоты за один кадр). Теперь спрыгнуть можно
    // с ЛЮБОЙ точки трассы — свободное падение, как в середине;
    // штатная высадка у финиша осталась только автосходу (t ≥ 0.998)
    if (this.t < 0.998) {
      this.detach(player)
      this.cablePoint(this.t, this._p)
      player.pos.set(this._p.x, this._p.y - ZIP.hangH + 0.4, this._p.z)
      player.setState('freefall')
      this._dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      // v59 БАГФИКС «мёртвая инерция»: бросок писался в player.vel,
      // который физика падения НЕ ЧИТАЕТ (она интегрирует ffVel) —
      // сход с троса падал отвесным столбом без баллистической дуги
      const vJump = Math.min(this.v, 9)
      player.ffVel.set(this._dir.x * vJump, 0, this._dir.z * vJump)
      player.vel.copy(this._dir).multiplyScalar(vJump)
      return 'ПРЫЖОК СО «СТРЕЛЫ» — ПАРАШЮТ!'
    }
    // хвост трассы: штатный сход у финиша
    this.detach(player)
    this.arrive(player)
    return 'ПРИБЫЛИ: ПОЛЕ У ЛУГОВОГО'
  }

  /** смерть/конец матча: отпустить (без высадки) */
  detachPlayer(player: PlayerController) {
    if (!this.riding) return
    this.detach(player)
  }

  private detach(player: PlayerController) {
    this.riding = false
    this.v = 0
    this.trolley.visible = false
    player.driving = false
    player.crouched = false   // v52: висели под тросом — распрямились
  }

  /** штатная высадка на финише: шаг вперёд по курсу, на землю */
  private arrive(player: PlayerController) {
    const fx = ZIPLINE.bx + Math.sin(this.yaw) * 1.3
    const fz = ZIPLINE.bz + Math.cos(this.yaw) * 1.3
    const fy = Math.max(floorHeight(fx, fz, ZIPLINE.by), 0)
    player.pos.set(fx, fy + 0.02, fz)
    player.setState('ground')
    player.grounded = true
    player.vel.set(0, 0, 0)
    player.yaw = this.yaw
  }

  update(dt: number, player: PlayerController) {
    if (!this.riding) return
    // локальный наклон троса (провис: старт резвее середины)
    const y1 = this.cablePoint(Math.max(0, this.t - ZIP.slopeEps), this._p).y
    const y2 = this.cablePoint(Math.min(1, this.t + ZIP.slopeEps), this._p).y
    const slope = (y2 - y1) / (2 * ZIP.slopeEps * this.L)
    const a = -slope * 9.8 + ZIP.push
    this.v = Math.max(0, Math.min(ZIP.vMax, this.v + a * dt))
    // тормозной v-гейт: не разгоняться выше, чем гасится до нуля
    // у финишного бруса (v ≤ √(2·brakeA·остаток)). v52-доводка:
    // мягкое «подтягивание» к кривой (v−7·dt, но не ниже vAllow) —
    // чистый a=−brakeA НЕ ДОГОНЯЛ кривую (v² и vAllow² остывают
    // одинаково → приезд на 11 м/с); подтяг сходится за ~0.8 с
    if (this.t > ZIP.brakeFrom) {
      const vAllow = Math.sqrt(2 * ZIP.brakeA * (1 - this.t) * this.L)
      if (this.v > vAllow) this.v = Math.max(vAllow, this.v - 7 * dt)
    }
    this.t += this.v * dt / this.L
    if (this.t >= 0.998) {
      // доехали: сход у финишных столбов
      this.detach(player)
      this.arrive(player)
      return
    }
    this.cablePoint(this.t, this._p)
    // тележка — чуть ВПЕРЕДИ по курсу (рукоять в поле зрения
    // пилота, «держишься» за неё; VLM-урок v52: под самой камерой
    // она была за нижней кромкой кадра)
    this.trolley.position.set(
      this._p.x + Math.sin(this.yaw) * 0.6,
      this._p.y,
      this._p.z + Math.cos(this.yaw) * 0.6,
    )
    this.trolley.rotation.y = this.yaw
    // лёгкое «задирание» тележки носом по локальному наклону
    this.trolley.rotation.x = Math.atan(slope) * 0.6
    this.syncPlayer(player)
  }

  private syncPlayer(player: PlayerController) {
    player.pos.set(this._p.x, this._p.y - ZIP.hangH, this._p.z)
    player.yaw = this.yaw
  }

  dispose() {
    this.trolley.parent?.remove(this.trolley)
    this.trolley.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose?.() })
  }
}
