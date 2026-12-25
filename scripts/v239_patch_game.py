#!/usr/bin/env python3
# v239 «ЗИМА»: проводка режима в game.ts — тип режима, флаг ДО сборки
# мира, следы/снегопад/снег на материалах, зимний свет, HUD-поля,
# очистка при выходе. Каждая замена проверяется на единственность.
import sys

P = 'src/lib/game/game.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


# 1) импорт зимнего модуля
rep("""import type { DayState } from './daycycle'
""", """import type { DayState } from './daycycle'
// v239 «ЗИМА»: следы на снегу, снегопад, снег на материалах, зимний свет
import { SnowTracks, Snowfall, applySnowShaders, clearSnowShaders, winterizeDay, winterTempC, setWinter } from './winter'
import type { FootKind } from './winter'
""")

# 2) тип режима
rep("""  mode?: 'br' | 'free'
}
""", """  mode?: 'br' | 'free' | 'winter'
  /** v239 «ЗИМА»: 'winter' — тот же остров ОТКРЫТЫМ МИРОМ, но зимой:
   *  море/озёра/пруды под льдом, снег, занос машин, следы. «Бой» и
   *  «Свободный мир» не затронуты */
}
""")

# 3) поля HUD-состояния
rep("""  freeMode: boolean
  riding: boolean         // v28 «ВЫСОТА»: едем в кабинке канатки
""", """  freeMode: boolean
  /** v239 «ЗИМА»: плашка «ЗИМА · −N °C» и морозная кайма экрана */
  winter: boolean
  tempC: number
  riding: boolean         // v28 «ВЫСОТА»: едем в кабинке канатки
""")

# 4) поля класса
rep("""  freeMode = false
  /** v156 «ТИМЛАПС»""", """  freeMode = false
  /** v239 «ЗИМА»: остров под снегом и льдом (правила свободного мира) */
  winterMode = false
  private snowTracks: SnowTracks | null = null
  private snowfall: Snowfall | null = null
  private _snowSweepT = 0
  /** v239: дома (под крышей следов и снежной вязкости нет) */
  private _roofSpots: { x: number; z: number; w: number; d: number; c: number; s: number; y1: number }[] = []
  /** v156 «ТИМЛАПС»""")

# 5) конструктор: флаг ДО сборки мира
rep("""    // v75 «СВОБОДНЫЙ МИР»: ветка конструктора ниже (без самолёта)
    this.freeMode = settings.mode === 'free'
""", """    // v75 «СВОБОДНЫЙ МИР»: ветка конструктора ниже (без самолёта)
    // v239 «ЗИМА»: отдельный режим — открытый мир зимой (та же карта
    // под снегом и льдом). Флаг — ДО сборки мира: тогда вода строится
    // льдом. «Бой» и «Свободный мир» зимний модуль не видят
    this.winterMode = settings.mode === 'winter'
    setWinter(this.winterMode)
    this.freeMode = settings.mode === 'free' || this.winterMode
""")

# 6) «под крышей»
rep("""  private initNatureIsland(): void {
""", """  /** v239 «ЗИМА»: точка под крышей дома (следов и снежной вязкости
   *  внутри нет); поворот дома — через локальные координаты */
  private underRoof(x: number, y: number, z: number): boolean {
    for (const r of this._roofSpots) {
      const dx = x - r.x, dz = z - r.z
      if (Math.abs(dx) > r.w + r.d || Math.abs(dz) > r.w + r.d) continue
      const lx = dx * r.c - dz * r.s
      const lz = dx * r.s + dz * r.c
      if (Math.abs(lx) <= r.w && Math.abs(lz) <= r.d && y <= r.y1) return true
    }
    return false
  }

  private initNatureIsland(): void {
""")

# 7) проводка после сборки мира
rep("""    this.initNatureIsland()
    // v219 «АРЕНА» ДИАГНОСТИКА""", """    this.initNatureIsland()
    // v239 «ЗИМА»: следы на снегу (игрок, звери, машины), снегопад,
    // список домов («под крышей» следов нет). Снег на материалах —
    // обходом сцены в update() каждые 2 с (природа, машины и кит
    // солдата подгружаются позже конструктора)
    if (this.winterMode) {
      this.snowTracks = new SnowTracks(this.scene, settings.quality, groundHeight)
      this.snowfall = new Snowfall(this.scene, settings.quality)
      for (const t of this.world.towns) {
        for (const b of t.buildings) {
          this._roofSpots.push({
            x: b.cx, z: b.cz, w: b.w / 2 + 0.3, d: b.d / 2 + 0.3,
            c: Math.cos(-b.rot), s: Math.sin(-b.rot),
            y1: groundHeight(b.cx, b.cz, 999) + b.h,
          })
        }
      }
      this.player.onFootprint = (x, y, z, yaw) => {
        if (this.underRoof(x, y, z) || inTunnelVoid(x, y, z)) return
        this.snowTracks?.addFootprint('boot', x, y, z, yaw)
      }
      this.fauna.onTrack = (a, side) => {
        if (this.underRoof(a.pos.x, a.pos.y, a.pos.z)) return
        const kind: FootKind = a.kind === 'deer' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'
        const lat = a.kind === 'hare' ? 0.05 : a.kind === 'deer' ? 0.17 : 0.09
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw)
        this.snowTracks?.addFootprint(kind, a.pos.x + fx * 0.2 + fz * side * lat, a.pos.y,
          a.pos.z + fz * 0.2 - fx * side * lat, a.yaw, 0.72)
      }
      this.vehicles.hooks.onSnowTrack = (v, k) => {
        if (this.underRoof(v.pos.x, v.pos.y, v.pos.z)) return
        const ex = vehHalfExtents(v.kind)
        const tyreW = v.kind === 'truck' ? 0.32 : v.kind === 'moto' ? 0.12 : v.kind === 'bike' ? 0.07 : 0.25
        this.snowTracks?.addVehicleTrack(v.pos.x, v.pos.y, v.pos.z, v.yaw + (v.slideYaw ?? 0), ex.hx, ex.hz, tyreW, k)
      }
    }
    // v219 «АРЕНА» ДИАГНОСТИКА""")

# 8) зимний свет
rep("""    dayStateAt(dayP, this._dayState)
""", """    dayStateAt(dayP, this._dayState)
    if (this.winterMode) winterizeDay(this._dayState)   // v239 «ЗИМА»: низкое солнце, свет от снега
""")

# 9) кадр: снегопад, заметание следов, снег на подгрузившихся материалах
rep("""    this.vehicles.roadGrip = this.weather.gripK
""", """    this.vehicles.roadGrip = this.weather.gripK
    // v239 «ЗИМА»: снегопад (интенсивность — снежный фронт погоды),
    // заметание старых следов, снег на материалах, подгрузившихся
    // после конструктора (природа/машины/кит — каждые 2 с)
    if (this.winterMode) {
      if (this.snowfall) {
        this.snowfall.intensity = this.weather.snowK
        this.snowfall.update(dt, this.camera.position, this.matchTime)
      }
      this.snowTracks?.update(dt)
      this._snowSweepT -= dt
      if (this._snowSweepT <= 0) {
        this._snowSweepT = 2
        applySnowShaders(this.scene, this.world.terrainMesh.material as THREE.Material)
      }
    }
""")

# 10) HUD
rep("""      zoneLabel: this.freeMode ? 'СВОБОДНЫЙ МИР' : this.zone.label(),
      // v75 «СВОБОДНЫЙ МИР»: плачка режима вместо «N В ЖИВЫХ»
      freeMode: this.freeMode,
""", """      zoneLabel: this.winterMode ? 'ЗИМА' : this.freeMode ? 'СВОБОДНЫЙ МИР' : this.zone.label(),
      // v75 «СВОБОДНЫЙ МИР»: плачка режима вместо «N В ЖИВЫХ»
      freeMode: this.freeMode,
      // v239 «ЗИМА»: плашка «ЗИМА · −N °C» (мороз усиляется ночью,
      // ослабевает в оттепель-метель)
      winter: this.winterMode,
      tempC: this.winterMode ? winterTempC(this._dayState.nightK, this.weather.cloudK, this.weather.snowK) : 0,
""")

# 11) выход
rep("""    this.weather.dispose(this.scene)
    this.plane?.dispose(this.scene)
""", """    this.weather.dispose(this.scene)
    // v239 «ЗИМА»: следы/снегопад — в утиль, снег с материалов снят
    // (кит солдата, прототипы машин и природы — синглтоны и живут
    // дольше партии), флаг режима погашен
    this.snowTracks?.dispose()
    this.snowTracks = null
    this.snowfall?.dispose()
    this.snowfall = null
    if (this.winterMode) {
      clearSnowShaders()
      setWinter(false)
    }
    this.plane?.dispose(this.scene)
""")

open(P, 'w', encoding='utf-8').write(s)
print('game.ts: режим «Зима» подключён')
