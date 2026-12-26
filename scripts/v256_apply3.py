#!/usr/bin/env python3
# v256_apply3.py — ОПТИМИЗАЦИЯ «ЛУТ-КОЛЬЦА В ОДИН ВЫЗОВ»:
# аудит v256: 2624 draw calls, из них ~400-600 — кольца-подсветки
# редкости лута (по одному Mesh на предмет, 14-сегм. цилиндр).
# Теперь: ОДИН InstancedMesh на все кольца (instanceColor для цвета
# редкости), синхронизация в update() по видимым сущностям.
# Плюс: дальний лут (>60 м) не отбрасывает тень — castShadow ×2
# вызова на 60fps, а на 60 м тень ящика 30 см неразличима.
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

patch('src/lib/game/loot.ts', [
    # 1) поля менеджера: пул колец
    ("""export class LootManager {
  entities: LootEntity[] = []
  scene: THREE.Scene""",
     """export class LootManager {
  entities: LootEntity[] = []
  scene: THREE.Scene
  // v256 «КОЛЬЦА В ОДИН ВЫЗОВ»: все кольца-подсветки редкости —
  // ОДИН InstancedMesh (instanceColor = цвет tier). Больше не
  // рисуем по мешу на предмет: аудит показал 400-600 вызовов/кадр
  // только кольцами из 2624. Поле _ringIM ленивое (создаётся при
  // первом спавне), счётчик растёт с запасом ×2 (кратен 512)
  private ringIM: THREE.InstancedMesh | null = null
  private ringN = 0
  private _m4 = new THREE.Matrix4()
  private _c3 = new THREE.Color()"""),
    # 2) спавн: кольцо — не отдельный меш, а слот в пуле
    ("""    // кольцо-подсветка редкости (общая геометрия)
    const ring = new THREE.Mesh(lootRingGeo, this.ringMat(tier))
    // v50 «ГРИБ»: гриб «растёт из земли» — кольцо у самой земли,
    // без подъёма 0.18 м (ящик/бутылка — как раньше)
    const isShroom = item.kind === 'heal' && item.id === 'mushroom'
    ring.position.y = isShroom ? 0.02 : 0.03
    mesh.add(ring)""",
     """    // v256: кольцо-подсветка редкости — СЛОТ в общем InstancedMesh
    // (см. updateRingPool): рисуется всеми сущностями одним вызовом.
    // v50 «ГРИБ»: гриб «растёт из земли» — кольцо у самой земли
    const isShroom = item.kind === 'heal' && item.id === 'mushroom'
    ;(mesh.userData as { ringY?: number; ringTier?: LootTier }).ringY = isShroom ? 0.02 : 0.03
    ;(mesh.userData as { ringTier?: LootTier }).ringTier = tier
    this.ringN++"""),
    # 3) update(): собрать матрицы видимых колец + тени дальнего лута
    ("""  update(playerPos: THREE.Vector3) {
    const maxD2 = 270 * 270
    for (const e of this.entities) {
      if (!e.alive) continue
      const dx = e.pos.x - playerPos.x
      const dz = e.pos.z - playerPos.z
      const d2 = dx * dx + dz * dz
      e.mesh.visible = d2 < maxD2
      // v236: ближнее оружие — текстурный комплект, дальнее — слитый меш
      updateGunLod(e.mesh, d2)
    }
  }""",
     """  update(playerPos: THREE.Vector3) {
    const maxD2 = 270 * 270
    // v256 «КОЛЬЦА В ОДИН ВЫЗОВ»: счётчик живых видимых колец —
    // потом count= у InstancedMesh (лишние слоты прячем scale 0)
    let rc = 0
    for (const e of this.entities) {
      if (!e.alive) continue
      const dx = e.pos.x - playerPos.x
      const dz = e.pos.z - playerPos.z
      const d2 = dx * dx + dz * dz
      e.mesh.visible = d2 < maxD2
      // v236: ближнее оружие — текстурный комплект, дальнее — слитый меш
      updateGunLod(e.mesh, d2)
      // v256 «ТЕНИ ДАЛЬНЕГО ЛУТА»: ближе 60 м — тень честная (заметна
      // на грунте), дальше — off: каждый castShadow ×2 вызова при
      // 60fps, а тень ящика 30 см с 60 м неразличима (аудит v256:
      // 3634 castShadow на 12479 мешей)
      const near = d2 < 3600
      if (e.mesh.castShadow !== near) e.mesh.castShadow = near
      // кольцо: слот в пуле
      const ud = e.mesh.userData as { ringY?: number; ringTier?: LootTier }
      if (ud.ringTier !== undefined && e.mesh.visible) {
        if (!this.ringIM) this.mkRingPool()
        if (this.ringIM && rc < this.ringIM.count) {
          const yaw = e.mesh.rotation.y
          this._m4.makeRotationY(yaw)
          this._m4.setPosition(e.pos.x, e.pos.y + (ud.ringY ?? 0.03), e.pos.z)
          this.ringIM.setMatrixAt(rc, this._m4)
          this._c3.setHex(RARITY_COLORS[ud.ringTier])
          this.ringIM.setColorAt(rc, this._c3)
          rc++
        }
      }
    }
    if (this.ringIM) {
      this.ringIM.count = rc
      this.ringIM.instanceMatrix.needsUpdate = true
      if (this.ringIM.instanceColor) this.ringIM.instanceColor.needsUpdate = true
    }
  }

  /** v256: создать/пересоздать пул колец (ёмкость ≥ ringN×2) */
  private mkRingPool() {
    if (this.ringIM) this.scene.remove(this.ringIM)
    const cap = Math.max(256, Math.ceil(this.ringN * 2 / 256) * 256)
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.30, depthWrite: false })
    const im = new THREE.InstancedMesh(lootRingGeo, mat, cap)
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    im.count = 0
    im.frustumCulled = false
    im.renderOrder = 2
    this.scene.add(im)
    this.ringIM = im
  }"""),
    # 4) удаление сущности (death crate pickup): пересчёт счётчика
    ("""    this.scene.remove(e.mesh)""",
     """    this.scene.remove(e.mesh)
    // v256: кольцо слота умирает вместе с сущностью — pool.count
    // пересчитается в update() (ringN не уменьшаем: ёмкость с запасом)"""),
])
print('ПАТЧ v256-3 ПРИМЕНЁН')
