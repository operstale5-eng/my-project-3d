#!/usr/bin/env python3
# v256_apply2.py — чехлы фар + поворотники: маленькие светящиеся
# меши на бампере КАЖДОЙ машины (GLB и процедурные). Ставятся в
# spawn() после сборки модели; материалы регистрируются в
# mesh.userData.hlMats — их переключает блок света в game.ts
# (фары по тумблеру H / авто у ботов ночью; аварийки при ударе).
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

patch('src/lib/game/vehicles.ts', [
    # --- helper + установка чехлов в spawn() ---
    ("""    const yaw = yawOverride ?? rand() * Math.PI * 2
    built.group.position.copy(pos)
    built.group.rotation.y = yaw
    this.scene.add(built.group)""",
     """    const yaw = yawOverride ?? rand() * Math.PI * 2
    built.group.position.copy(pos)
    built.group.rotation.y = yaw
    // v256 «ФАРЫ/АВАРИЙКИ»: светящиеся чехлы на бампере. У GLB-машин
    // свои фары в текстуре — наши точки чуть ПОВЕРХ бампера (0.03 м
    // от кромки), читаются и днём. Материалы — ОБЩИЕ на машину (2
    // фар + 4 поворотника): game.ts переключает emissive, не трогая
    // геометрию. Водный транспорт и санки — без фар (лодки/санки)
    {
      const noLights = isBoat || isRow || isSled || isBike
      if (!noLights) {
        const he = vehHalfExtents(kind)
        const fy = isTruck || isApc ? 1.05 : isMoto || isSnm ? 0.85 : 0.95
        const headMat = new THREE.MeshLambertMaterial({ color: 0xf7ecc0, emissive: 0x6a6448 })
        const hazMat = new THREE.MeshLambertMaterial({ color: 0xd8721a, emissive: 0x4a2c08 })
        const lightGeo = new THREE.SphereGeometry(0.09, 8, 6)
        const head: THREE.MeshLambertMaterial[] = []
        const haz: THREE.MeshLambertMaterial[] = []
        // фары: 2 точки на передней кромке (нос = локальный +Z)
        for (const sx of [-1, 1]) {
          const m = headMat.clone()
          const hl = new THREE.Mesh(lightGeo, m)
          hl.position.set(sx * he.hx * 0.62, fy, he.hz * 0.99)
          built.group.add(hl)
          head.push(m)
        }
        // поворотники: 4 угла (перед+зад) — аварийки/повороты
        for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as [number, number][]) {
          const m = hazMat.clone()
          const hz = new THREE.Mesh(lightGeo, m)
          hz.position.set(sx * (he.hx + 0.03), fy + 0.12, sz * he.hz * 0.97)
          hz.scale.setScalar(0.75)
          built.group.add(hz)
          haz.push(m)
        }
        ;(built.group.userData as { hlMats?: { head: THREE.MeshLambertMaterial[]; haz: THREE.MeshLambertMaterial[] } }).hlMats = { head, haz }
      }
    }
    this.scene.add(built.group)"""),
])

# --- upgradeVehiclesToGLB: при замене процедурных на GLB чехлы теряются —
# перенесём их в новый контент (vehicles3d). Вставка в конце цикла upgrade.
patch('src/lib/game/vehicles3d.ts', [
    ("""    const pos = e.mesh.position.clone()
    const yaw = e.mesh.rotation.y
    e.mesh.clear()""",
     """    const pos = e.mesh.position.clone()
    const yaw = e.mesh.rotation.y
    // v256: сохранить фары/поворотники (userData.hlMats + их меши) —
    // clear() сносит всё; переустановим после сборки
    const hlMats = (e.mesh.userData as { hlMats?: { head: THREE.MeshLambertMaterial[]; haz: THREE.MeshLambertMaterial[] } }).hlMats
    const lightMeshes = hlMats ? e.mesh.children.filter(c => c.type === 'Mesh' && ((c as THREE.Mesh).material as THREE.Material).type === 'MeshLambertMaterial') : []
    e.mesh.clear()"""),
    ("""    e.mesh.position.copy(pos)
    e.mesh.rotation.y = yaw
    e.mesh.visible = true
    out.push({ upgraded: 1, wheels: built.wheels, frontSteer: built.frontSteer, wheelR: built.wheelR })""",
     """    e.mesh.position.copy(pos)
    e.mesh.rotation.y = yaw
    e.mesh.visible = true
    // v256: вернуть чехлы фар/поворотников на GLB-кузов
    if (hlMats) {
      for (const lm of lightMeshes) e.mesh.add(lm)
      ;(e.mesh.userData as { hlMats?: unknown }).hlMats = hlMats
    }
    out.push({ upgraded: 1, wheels: built.wheels, frontSteer: built.frontSteer, wheelR: built.wheelR })"""),
])
print('ПАТЧ v256-2 ПРИМЕНЁН')
