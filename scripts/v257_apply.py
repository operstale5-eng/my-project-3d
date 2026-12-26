#!/usr/bin/env python3
# v257_apply.py — ОПТИМИЗАЦИЯ «МЕРЖ ЛУТ-МОДЕЛЕЙ»: при загрузке GLB
# сливаем все меши прототипа в 1-2 меша (по материалам). Клонирование
# групп по мешам (ammo9: 7 мешей × 280 пачек = 1935 мешей) — главный
# остаточный источник мешей в аудите v256. После мержа: 1-2 меша на
# предмет (−1500+ мешей в сцене), draw calls падают соответственно.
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

patch('src/lib/game/lootglb.ts', [
    # импорт mergeGeometries
    ("""import * as THREE from 'three'""",
     """import * as THREE from 'three'
// v257 «МЕРЖ»: сливаем меши GLB-прототипа в 1-2 меша (по материалам)
// при загрузке — клон для КАЖДОГО предмета лута становится одним
// мешем вместо группы (ammo9: 7 мешей × 280 пачек = 1935 → 280)
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'"""),
    # мерж прототипа после нормировки
    ("""      const b2 = new THREE.Box3().setFromObject(root)
      root.position.y -= b2.min.y - (def.lift ?? 0)
      glbCache.set(key, root)""",
     """      const b2 = new THREE.Box3().setFromObject(root)
      root.position.y -= b2.min.y - (def.lift ?? 0)
      // v257 «МЕРЖ»: собрать все меши прототипа в 1-2 (по материалам).
      // Анимаций в лут-моделях нет (статика), нормали/uv сохраняются;
      // материал-клон у каждого меша заменяем ОБЩИМ по ключу (у clones
      // .clone() материала плодил 4114 уникальных в аудите v256)
      root.updateMatrixWorld(true)
      const byMat = new Map()
      root.traverse(o => {
        if (!(o as THREE.Mesh).isMesh) return
        const m = o as THREE.Mesh
        const geo = m.geometry.clone()
        geo.applyMatrix4(m.matrixWorld)
        // общий материал: по uuid источника (клонирование не плодит)
        const src = Array.isArray(m.material) ? m.material[0] : m.material
        if (!byMat.has(src)) byMat.set(src, [])
        byMat.get(src).push(geo)
      })
      if (byMat.size > 0) {
        const merged = new THREE.Group()
        for (const [mat, geos] of byMat) {
          const g = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
          if (g) merged.add(new THREE.Mesh(g, mat))
        }
        if (merged.children.length > 0) {
          // центр/масштаб уже в геометрии — нормировка та же
          glbCache.set(key, merged)
          fireLoaded()
          return
        }
      }
      glbCache.set(key, root)"""),
])
print('ПАТЧ v257 ПРИМЕНЁН')
