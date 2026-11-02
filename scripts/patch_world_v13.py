#!/usr/bin/env python3
# v13: РАДИОСТАНЦИЯ «ГОРИЗОНТ» — новая локация на холме
P = 'src/lib/game/world.ts'
src = open(P, encoding='utf-8').read()
count = 0

def rep(old, new):
    global src, count
    assert old in src, 'NOT FOUND: ' + old[:90]
    src = src.replace(old, new, 1)
    count += 1

# 1) тип локации
rep("export type TownKind = 'village' | 'town' | 'military' | 'port' | 'ruins' | 'farm' | 'sawmill'",
    "export type TownKind = 'village' | 'town' | 'military' | 'port' | 'ruins' | 'farm' | 'sawmill' | 'radio'")

# 2) сама локация (холм h≈20.5, 226 м от ближайшего города) + дорога Р-13
rep("""  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12, tier: 'common', buildingCount: 5, radius: 75, kind: 'ruins' },
]""",
    """  { name: 'РУИНЫ «СТАРЫЙ ФОРТ»', x: -250, z: -560, flat: 110, baseH: 12, tier: 'common', buildingCount: 5, radius: 75, kind: 'ruins' },
  // v13 «ГОРИЗОНТ»: режимный объект связи на восточном холме (h≈20.5)
  { name: 'РАДИОСТАНЦИЯ «ГОРИЗОНТ»', x: 225, z: 50, flat: 85, baseH: 20.5, tier: 'military', buildingCount: 4, radius: 55, kind: 'radio' },
]""")

rep("""export const ROAD_LINKS: [number, number][] = [
  [0, 4], [1, 4], [2, 4], [3, 4], [5, 4], [6, 4], [7, 4],
  [8, 1], [9, 2], [9, 3], [10, 1], [7, 8],
]""",
    """export const ROAD_LINKS: [number, number][] = [
  [0, 4], [1, 4], [2, 4], [3, 4], [5, 4], [6, 4], [7, 4],
  [8, 1], [9, 2], [9, 3], [10, 1], [7, 8], [11, 4],
]""")

# 3) типы зданий для 'radio'
rep("""    case 'farm': return r < 0.35 ? 'barn' : r < 0.6 ? 'house' : 'shed'""",
    """    case 'farm': return r < 0.35 ? 'barn' : r < 0.6 ? 'house' : 'shed'
    case 'radio': return r < 0.5 ? 'warehouse' : r < 0.8 ? 'shed' : 'twostory'""")

# 4) имена для знаков + номер трассы
rep("""  const SHORT_NAMES = ['КАМЕНКА', 'ПРИМОРСК', 'ДУБКИ', 'ЖЕЛЕЗНОГОРСК', 'ЦЕНТРАЛЬНЫЙ',
    'ЗАРЕЧЬЕ', 'БАЗА «ЩИТ»', 'ЛУГОВОЕ', 'ЛЕСНАЯ', 'ПОРТ «ЗАТОН»', 'СТАРЫЙ ФОРТ']""",
    """  const SHORT_NAMES = ['КАМЕНКА', 'ПРИМОРСК', 'ДУБКИ', 'ЖЕЛЕЗНОГОРСК', 'ЦЕНТРАЛЬНЫЙ',
    'ЗАРЕЧЬЕ', 'БАЗА «ЩИТ»', 'ЛУГОВОЕ', 'ЛЕСНАЯ', 'ПОРТ «ЗАТОН»', 'СТАРЫЙ ФОРТ', 'ГОРИЗОНТ']""")

rep("""  const ROUTE_NUMS = ['Р-1', 'Р-2', 'Р-3', 'Р-4', 'Р-5', 'Р-6', 'Р-7', 'Р-8', 'Р-9', 'Р-10', 'Р-11', 'Р-12']""",
    """  const ROUTE_NUMS = ['Р-1', 'Р-2', 'Р-3', 'Р-4', 'Р-5', 'Р-6', 'Р-7', 'Р-8', 'Р-9', 'Р-10', 'Р-11', 'Р-12', 'Р-13']""")

# 5) въездной щит: подпись объекта связи
rep("""        kind === 'military' ? 'РЕЖИМНАЯ ТЕРРИТОРИЯ' : kind === 'ruins' ? 'ОБЪЕКТ КУЛЬТУРНОГО НАСЛЕДИЯ'
          : kind === 'port' ? 'МОРСКОЙ ПОРТ' : 'НАСЕЛЁННЫЙ ПУНКТ',""",
    """        kind === 'military' ? 'РЕЖИМНАЯ ТЕРРИТОРИЯ' : kind === 'radio' ? 'ОБЪЕКТ СВЯЗИ · ОГРАНИЧЕН ДОСТУП'
          : kind === 'ruins' ? 'ОБЪЕКТ КУЛЬТУРНОГО НАСЛЕДИЯ'
          : kind === 'port' ? 'МОРСКОЙ ПОРТ' : 'НАСЕЛЁННЫЙ ПУНКТ',""")

# 6) спец-секция: радиовышка с двумя маршами, тарелки, генератор
rep("""  // ---------- Ферма: забор, поле, стога ----------""",
    """  // ---------- v13 «ГОРИЗОНТ»: радиостанция на холме ----------
  // Радиовышка-«качели»: два прямых марша (16+16 ступеней) с площадками
  // L1 (5.24) и L2 (10.48); на верхней площадке — ствол антенны с
  // красно-белыми секциями и проблесковым огнём. Военный лут наверху.
  {
    const radio = towns.find(t => t.kind === 'radio')
    if (radio) {
      const tx = radio.x, tz = radio.z
      const by = terrainHeight(tx, tz)
      const steelMat = lam(0x5a626b)
      const concMat = lam(0x8f8d86)
      const railMat = lam(0x3a3f42)
      const redMat = lam(0xc03028)
      const whiteMat = lam(0xe8e6e0)

      // площадки: L1 в центре, L2 — севернее (туда приходит 2-й марш)
      const L1Z = tz, L2Z = tz - 7.9
      const PLAT = 4.6
      const mkPlatform = (pz: number, topY: number) => {
        const plat = new THREE.Mesh(boxGeo, concMat)
        plat.scale.set(PLAT, 0.3, PLAT)
        plat.position.set(tx, topY - 0.15, pz)
        plat.castShadow = hi; plat.receiveShadow = hi
        staticRoot.add(plat)
        colliders.push({ kind: 'box', cx: tx, cz: pz, y0: topY - 0.3, y1: topY, hx: PLAT / 2, hz: PLAT / 2 })
      }
      mkPlatform(L1Z, by + 5.24)
      mkPlatform(L2Z, by + 10.48)

      // ноги: 4 по углам L2 + 2 южных по углам L1 (вся конструкция стоит)
      const legGeo = new THREE.CylinderGeometry(0.16, 0.2, 10.6, 8)
      for (const [ox, oz] of [[-2.2, -10.1], [2.2, -10.1], [-2.2, 2.1], [2.2, 2.1]] as [number, number][]) {
        const leg = new THREE.Mesh(legGeo, steelMat)
        leg.position.set(tx + ox, by + 5.3, tz + oz)
        leg.castShadow = hi
        staticRoot.add(leg)
        colliders.push({ kind: 'cylinder', cx: tx + ox, cz: tz + oz, y0: by, y1: by + 10.6, r: 0.22 })
      }
      // раскосы (визуальные)
      for (const ox of [-2.2, 2.2]) {
        const brace = new THREE.Mesh(boxGeo, steelMat)
        brace.scale.set(0.1, 0.1, 12.4)
        brace.position.set(tx + ox, by + 5.3, tz - 4.0)
        brace.rotation.x = 0.42
        staticRoot.add(brace)
      }

      // перила: L1 (проёмы на юг-вход и север-выход) и L2 (проём на юг)
      const rail = (cz: number, x0: number, x1: number, topY: number) => {
        const r = new THREE.Mesh(boxGeo, railMat)
        r.scale.set(x1 - x0, 1.0, 0.08)
        r.position.set(tx + (x0 + x1) / 2, topY + 0.5, cz)
        r.castShadow = hi
        staticRoot.add(r)
        colliders.push({ kind: 'box', cx: tx + (x0 + x1) / 2, cz, y0: topY, y1: topY + 1.0, hx: (x1 - x0) / 2, hz: 0.04 })
      }
      // L1: юг (проём под вход с марша 1 у восточного края), север (проём у запада)
      rail(L1Z + PLAT / 2 - 0.06, -2.2, 0.8, by + 5.24)
      rail(L1Z - PLAT / 2 + 0.06, -2.2, 0.2, by + 5.24)
      rail(L1Z - 1.6, -PLAT / 2 + 0.06, -PLAT / 2 + 0.06 + 0.08, by + 5.24) //西侧
      rail(L1Z + 1.6, PLAT / 2 - 0.14, PLAT / 2 - 0.06, by + 5.24) // восток
      // L2: юг (проём у восточного края — выход марша 2), север — сплошная
      rail(L2Z + PLAT / 2 - 0.06, -2.2, 0.8, by + 10.48)
      rail(L2Z - PLAT / 2 + 0.06, -2.3, 2.3, by + 10.48)
      rail(L2Z - 1.6, -PLAT / 2 + 0.06, -PLAT / 2 + 0.14, by + 10.48)
      rail(L2Z + 1.6, PLAT / 2 - 0.14, PLAT / 2 - 0.06, by + 10.48)

      // марш 1: с юга (земля) на L1 — вдоль восточной стороны
      addStairs(tx + 2.3, tz + 5.8, by, 16, 'n')
      // марш 2: с L1 на L2 — вдоль западной стороны, верх стыкуется в южный край L2
      addStairs(tx - 2.3, tz - 2.05, by + 5.24, 16, 'n')
      // подпорки под марш 2
      for (const sz of [-4.2, -6.2]) {
        const sup = new THREE.Mesh(boxGeo, steelMat)
        const sh = 0.32 * Math.max(1, Math.round((5.8 - Math.abs(sz - 2.05)) / 0.5) + 2)
        sup.scale.set(0.14, sh, 0.14)
        sup.position.set(tx - 2.3, by + sh / 2, tz + sz)
        staticRoot.add(sup)
      }

      // ствол антенны: красно-белые секции над L2 + проблесковый огонь
      {
        let ay = by + 10.48
        for (let i = 0; i < 9; i++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.022, 0.33 - i * 0.022, 2.2, 8), i % 2 === 0 ? redMat : whiteMat)
          ay += 2.2
          seg.position.set(tx, ay - 1.1, L2Z)
          seg.castShadow = hi
          staticRoot.add(seg)
        }
        // оголовок: шпиль + проблесковый огонь (светится и без света)
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 6), steelMat)
        tip.position.set(tx, ay + 0.6, L2Z)
        staticRoot.add(tip)
        const blink = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }))
        blink.position.set(tx, ay + 1.5, L2Z)
        staticRoot.add(blink)
        // растяжки
        const guyGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 4)
        for (const [gx, gz] of [[-3.4, -10.5], [3.4, -10.5], [-3.4, 2.5], [3.4, 2.5]] as [number, number][]) {
          const len = Math.hypot(gx, ay + 1 - by - gz * 0 - (by + 10.48 - by) - 10.48 + 0.1)
          const guy = new THREE.Mesh(guyGeo, steelMat)
          guy.scale.set(1, Math.hypot(gx - 0, (ay + 1) - (by + 0)), 1)
          guy.position.set(tx + gx / 2, (by + ay + 1) / 2, L2Z + gz / 2)
          guy.lookAt(tx, ay + 1, L2Z)
          guy.rotateX(Math.PI / 2)
          staticRoot.add(guy)
        }
      }

      // параболические тарелки (2 шт) — на tripode, наклонены на юг
      const dishMat = lam(0xd8dde2)
      for (const [dx, dz] of [[-9, 6], [10, 9]] as [number, number][]) {
        const dpos = { x: tx + dx, z: tz + dz }
        const dy = terrainHeight(dpos.x, dpos.z)
        // тренога
        for (const [lx, lz] of [[-0.9, -0.5], [0.9, -0.5], [0, 1.0]] as [number, number][]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), steelMat)
          leg.position.set(dpos.x + lx, dy + 1.3, dpos.z + lz)
          leg.rotation.x = lz !== 0 ? -0.3 : 0.3
          leg.castShadow = hi
          staticRoot.add(leg)
        }
        // тарелка (полусфера, открыта на юг и вверх)
        const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI), dishMat)
        dish.position.set(dpos.x, dy + 2.8, dpos.z)
        dish.rotation.set(-Math.PI / 2 + 0.5, 0, 0)
        dish.scale.set(1, 1, 0.55)
        dish.castShadow = hi
        staticRoot.add(dish)
        // облучатель
        const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), steelMat)
        feed.position.set(dpos.x, dy + 3.3, dpos.z + 0.35)
        feed.rotation.x = 0.9
        staticRoot.add(feed)
        colliders.push({ kind: 'cylinder', cx: dpos.x, cz: dpos.z, y0: dy, y1: dy + 3.4, r: 1.7 })
        // ящик с оборудованием у тарелки
        const rack = new THREE.Mesh(boxGeo, lam(0x4a5240))
        rack.scale.set(1.1, 0.8, 0.7)
        rack.position.set(dpos.x + 2.2, dy + 0.4, dpos.z + 1.4)
        rack.castShadow = hi
        staticRoot.add(rack)
        colliders.push({ kind: 'box', cx: dpos.x + 2.2, cz: dpos.z + 1.4, y0: dy, y1: dy + 0.8, hx: 0.55, hz: 0.35 })
        lootSpots.push({ x: dpos.x + 2.2, z: dpos.z + 1.4, y: dy + 0.9, tier: 'military', inside: false })
      }

      // дизель-генератор: корпус + выхлоп + канистры
      {
        const gx = tx - 8, gz = tz - 4
        const gy = terrainHeight(gx, gz)
        const gen = new THREE.Mesh(boxGeo, lam(0x54602a))
        gen.scale.set(2.4, 1.5, 1.3)
        gen.position.set(gx, gy + 0.75, gz)
        gen.castShadow = hi; gen.receiveShadow = hi
        staticRoot.add(gen)
        colliders.push({ kind: 'box', cx: gx, cz: gz, y0: gy, y1: gy + 1.5, hx: 1.2, hz: 0.65 })
        const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), steelMat)
        exhaust.position.set(gx - 0.8, gy + 2.0, gz)
        staticRoot.add(exhaust)
        // радиаторная решётка
        for (let i = 0; i < 4; i++) {
          const fin = new THREE.Mesh(boxGeo, steelMat)
          fin.scale.set(0.08, 1.0, 1.1)
          fin.position.set(gx + 1.18, gy + 0.75, gz - 0.4 + i * 0.28)
          staticRoot.add(fin)
        }
        lootSpots.push({ x: gx, z: gz + 1.6, y: gy + 0.25, tier: 'military', inside: false })
      }

      // военный лут на площадках (наверх — повод забраться)
      lootSpots.push({ x: tx + 0.9, z: L2Z - 0.6, y: by + 10.55, tier: 'military', inside: false })
      lootSpots.push({ x: tx - 0.8, z: L2Z + 0.5, y: by + 10.55, tier: 'military', inside: false })
      lootSpots.push({ x: tx - 0.7, z: L1Z + 0.4, y: by + 5.31, tier: 'mid', inside: false })
    }
  }

  // ---------- Ферма: забор, поле, стога ----------""")

open(P, 'w', encoding='utf-8').write(src)
print(f'OK: {count} правок применено к world.ts')
