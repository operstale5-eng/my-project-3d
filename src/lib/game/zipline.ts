// ============================================================
// v52 «СТРЕЛА»: ТРОСОВЫЙ СПУСК — вторая «летящая» достопримечательность
// острова (после «ИКАРА» v51). От смотровой башни МЕТЕОСТАНЦИИ
// «ВЕЕР» (высшая точка, палуба +6 м) по стальному тросу с лёгким
// провисом — вниз на поле у ЛУГОВОГО: 141 м, уклон 10.5%.
//
// v67 «СЕТЬ»: система управляет ВСЕЙ зиплайн-сетью острова
// (5 тросов, спецификации — ZIPLINES в world.ts): у каждой линии
// свои анкер/финиш/провис/имя; зацепиться можно у ЛЮБОГО анкера
// (ближайший), физика едина.
//
// Физика аркадная, но честная по энергии: ускорение — проекция
// g на локальный наклон троса (провис делает старт резвее
// середины) + постоянный подтяг 1.9 м/с² (пологая середина не
// должна «висеть»), торможение — v-гейт по остатку пути
// (v ≤ √(2·a_торм·s_ост)): финиш всегда мягкий, без тарана.
//
// Управление (руки на тележке — driving=true, без стрельбы):
//   [F] у анкера — зацепиться и ехать · [F] в пути — СПРЫГНУТЬ
//   (freefall < 85 м — купол сам, как с колеса v45)
// Высота старта 32.5 м → ноги проходят над лугом на 2–7 м:
// «полёт» над травой. Посадка — сама у финишных столбов.
// ============================================================

import * as THREE from 'three'
import { ZIPLINES, floorHeight } from './world'
import type { ZipSpec } from './world'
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
  /** старт с анкера — какой близостью берём (XZ) */
  boardR: 2.4,
  boardDy: 2.0,
  /** спрыгивание разрешено не раньше/не позже */
  jumpMin: 0.04,
  jumpMax: 0.82,
}

export class ZiplineSystem {
  riding = false
  /** v67: индекс линии в ZIPLINES, по которой едем (-1: не едем) */
  lineIdx = -1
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
    // ---- тележка: ролик + скоба + рукоять (видна только в езде) ----
    const g = new THREE.Group()
    const steel = new THREE.MeshLambertMaterial({ color: 0x8a9096 })
    const dark = new THREE.MeshLambertMaterial({ color: 0x2c3136 })
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5c38 })
    const box = new THREE.BoxGeometry(1, 1, 1)
    void dark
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

  private get spec(): ZipSpec { return ZIPLINES[this.lineIdx] }

  /** точка троса в параметре t (совпадает с визуалом world.ts) */
  cablePoint(t: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.spec
    out.set(
      s.ax + (s.bx - s.ax) * t,
      s.ay + (s.by - s.ay) * t - s.sag * Math.sin(Math.PI * t),
      s.az + (s.bz - s.az) * t,
    )
    return out
  }

  get speed(): number { return this.v }
  /** до финиша, м */
  get toEnd(): number { return (1 - this.t) * this.L }
  get progress(): number { return this.t }
  /** v67: имя текущей линии для HUD («СТРЕЛА») */
  get lineName(): string { return this.lineIdx >= 0 ? ZIPLINES[this.lineIdx].name : '' }
  /** v67: длина текущей линии (для полосы прогресса HUD) */
  get lineLen(): number { return this.lineIdx >= 0 ? this.L : 1 }

  /** v67: можно ли зацепиться — у ЛЮБОГО анкера сети; возвращает
   *  индекс БЛИЖАЙШЕЙ линии (МЕТЕО-хаб: 2 анкера в 3 м друг от
   *  друга — берём ту, к чьему анкеру стоим ближе), -1 = нельзя */
  boardable(pos: THREE.Vector3): number {
    if (this.riding) return -1
    let best = -1, bestD2 = ZIP.boardR * ZIP.boardR
    for (let i = 0; i < ZIPLINES.length; i++) {
      const s = ZIPLINES[i]
      const d2 = (s.ax - pos.x) ** 2 + (s.az - pos.z) ** 2
      if (d2 > bestD2) continue
      if (Math.abs(s.ay - pos.y) >= ZIP.boardDy) continue
      best = i; bestD2 = d2
    }
    return best
  }

  board(player: PlayerController, idx = 0): string {
    const s = ZIPLINES[idx] ?? ZIPLINES[0]
    this.lineIdx = ZIPLINES.indexOf(s)
    this.riding = true
    this.t = 0
    this.v = 0
    this.L = Math.hypot(s.bx - s.ax, s.bz - s.az)
    this.yaw = Math.atan2(s.bx - s.ax, s.bz - s.az)
    player.driving = true
    player.cancelActions()
    // VLM-урок v52: висим ПОД тросом — глаза ниже троса (crouch):
    // кабель виден сверху кадра, рукоять тележки — по центру
    player.crouched = true
    // v67 БАГФИКС «кадр в (0,0,0)» (наследие v52): syncPlayer писал
    // player.pos из СТЕЙЛ this._p (до первого update — нулевой
    // вектор) → на кадр между [F] и первым апдейтом игрок стоял
    // в начале координат. Точка троса снимается здесь же
    this.cablePoint(0, this._p)
    this.syncPlayer(player)
    this.trolley.visible = true
    this.audio.turretMount()
    return `ТРОС «${s.name}»: ПОЕХАЛИ! → ${s.to} · [F] — СПРЫГНУТЬ (ПАРАШЮТ)`
  }

  /** F: спрыгнуть в полёте / разминка на старте / выход на финише */
  exit(player: PlayerController): string {
    if (!this.riding) return ''
    const s = this.spec
    // ранний сход — обратно на палубу/в кабину у анкера.
    // v67: анкер не всегда над палубой (ФАКЕЛ — за парапетом,
    // СЕВЕР — за краем кольца) — spec.backD шагает НАЗАД по
    // трассе, spec.backDy — высота шага (v52: анкер над палубой,
    // backD 0 / +0.02 — поведение не изменилось)
    if (this.t < ZIP.jumpMin) {
      this.detach(player)
      player.pos.set(
        s.ax - Math.sin(this.yaw) * s.backD,
        s.ay + s.backDy,
        s.az - Math.cos(this.yaw) * s.backD,
      )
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
      // v67 БАГФИКС «МЁРТВАЯ ИНЕРЦИЯ-2» (пойман живым тестом v67):
      // vJump читался ПОСЛЕ detach() — а detach гасит this.v=0 —
      // «исправление» v59 писало в ffVel НОЛЬ: сход с троса падал
      // отвесным столбом, баллистической дуги не было НИКОГДА.
      // Скорость снимается ДО detach
      const vJump = Math.min(this.v, 9)
      this.cablePoint(this.t, this._p)
      this.detach(player)
      player.pos.set(this._p.x, this._p.y - ZIP.hangH + 0.4, this._p.z)
      player.setState('freefall')
      this._dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      // v59 БАГФИКС «мёртвая инерция»: бросок писался в player.vel,
      // который физика падения НЕ ЧИТАЕТ (она интегрирует ffVel) —
      // теперь пишем в ОБА (в ffVel — прежде всего)
      player.ffVel.set(this._dir.x * vJump, 0, this._dir.z * vJump)
      player.vel.copy(this._dir).multiplyScalar(vJump)
      return `ПРЫЖОК С «${s.name}» — ПАРАШЮТ!`
    }
    // хвост трассы: штатный сход у финиша.
    // v67 БАГФИКС «телепорт в никуда»: detach() гасит lineIdx
    // РАНЬШЕ arrive() — spec-геттер возвращал ZIPLINES[-1] =
    // undefined → TypeError в arrive. Спека снимается ДО detach
    // и передаётся высадке явно
    {
      const sEnd = this.spec
      this.detach(player)
      this.arriveAt(player, sEnd)
      return `ПРИБЫЛИ: ${sEnd.to}`
    }
  }

  /** смерть/конец матча: отпустить (без высадки) */
  detachPlayer(player: PlayerController) {
    if (!this.riding) return
    this.detach(player)
  }

  private detach(player: PlayerController) {
    this.riding = false
    this.lineIdx = -1
    this.v = 0
    this.trolley.visible = false
    player.driving = false
    player.crouched = false   // v52: висели под тросом — распрямились
  }

  /** v67: штатная высадка на финише: шаг вперёд по курсу, на
   *  землю. Спека передаётся явно — вызов идёт ПОСЛЕ detach()
   * (lineIdx уже погашен, v67-багфикс выше) */
  private arriveAt(player: PlayerController, s: ZipSpec) {
    const fx = s.bx + Math.sin(this.yaw) * 1.3
    const fz = s.bz + Math.cos(this.yaw) * 1.3
    const fy = Math.max(floorHeight(fx, fz, s.by), 0)
    player.pos.set(fx, fy + 0.02, fz)
    player.setState('ground')
    player.grounded = true
    player.vel.set(0, 0, 0)
    // v67: лицо по ходу (багфикс «СПИНА К ПОЕЗДКЕ» — см. syncPlayer)
    player.yaw = this.yaw + Math.PI
  }

  update(dt: number, player: PlayerController) {
    if (!this.riding) return
    const s = this.spec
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
      // доехали: сход у финишных столбов (спека ДО detach —
      // v67-багфикс «телепорт в никуда»)
      const sEnd = this.spec
      this.detach(player)
      this.arriveAt(player, sEnd)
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
    // v67 БАГФИКС «СПИНА К ПОЕЗДКЕ» (наследие v52): player.yaw
    // присваивался как atan2(dx, dz) — курс НА B, — но конвенция
    // взгляда движка ОБРАТНАЯ: forward = (−sin yaw, −cos yaw) →
    // седок ехал ЛИЦОМ НАЗАД (смотрел на башню/крышу, откуда
    // стартовал; поймано VLM-кадром: ВЫСОТКА в центре кадра в
    // езде). Лицо — ПО ходу: atan2(−dx, −dz) = yaw + π
    player.yaw = this.yaw + Math.PI
  }

  dispose() {
    this.trolley.parent?.remove(this.trolley)
    this.trolley.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose?.() })
  }
}
