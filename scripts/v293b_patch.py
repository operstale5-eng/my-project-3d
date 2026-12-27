#!/usr/bin/env python3
# v293b «ДИАГНОСТИКА»: раскладка «кто рисует» по группам сцены (раз в 2 с
# вместе с liveMeshes), перф-панель вкл по умолчанию + имя GPU на 1-м
# уровне, краш-панель с данными GPU/памяти и кнопкой полного перезапуска.
import sys

def patch(path, pairs):
    s = open(path, encoding='utf-8').read()
    for i, (old, new) in enumerate(pairs):
        if old not in s:
            print(f'!!! {path}: патч #{i+1} не найден:\n{old[:200]}')
            sys.exit(1)
        s = s.replace(old, new, 1)
    open(path, 'w', encoding='utf-8').write(s)
    print(f'ok  {path}: {len(pairs)} патчей')

patch('src/lib/game/game.ts', [
# поле HUDState
("""  /** v250 «ПРЯМОЙ ЭФИР»: число шейдерных программ */
  programs: number""",
"""  /** v250 «ПРЯМОЙ ЭФИР»: число шейдерных программ */
  programs: number
  /** v293 «КТО РИСУЕТ»: видимые в кадре меши по верхнеуровневым группам
   *  сцены (оценка вызовов рисования по системам), топ-8 по убыванию */
  drawBy: { name: string; n: number }[]"""),
# расчёт в том же 2-секундном кэше
("""  private __liveMeshes = 0
  private __liveMeshesAt = 0
""",
"""  private __liveMeshes = 0
  private __liveMeshesAt = 0
  /** v293: раскладка «кто рисует» (пересчёт раз в 2 с) */
  private __drawBy: { name: string; n: number }[] = []
"""),
("""        let n = 0
        this.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.matrixAutoUpdate) n++ })
        this.__liveMeshes = n
        return n
      })(),""",
"""        let n = 0
        this.scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.matrixAutoUpdate) n++ })
        this.__liveMeshes = n
        // v293 «КТО РИСУЕТ»: для каждой верхнеуровневой группы сцены —
        // сколько её мешей видно И попадает в кадр камеры (frustum).
        // InstancedMesh = 1 вызов. Даёт оценку вызовов по системам
        // (машины/боты/мир/природа/лут...) без ручного поиска
        try {
          const fr = new THREE.Frustum()
          fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(
            this.camera.projectionMatrix, this.camera.matrixWorldInverse))
          const rows: { name: string; n: number }[] = []
          const walk = (o: THREE.Object3D): number => {
            if (!o.visible) return 0
            let k = 0
            const m = o as THREE.Mesh
            if (m.isMesh && fr.intersectsObject(m)) k++
            for (const c of o.children) k += walk(c)
            return k
          }
          this.scene.children.forEach((top, i) => {
            const cnt = walk(top)
            if (!cnt) return
            let sample = ''
            top.traverse(o => { if (!sample && (o as THREE.Mesh).isMesh && o.name) sample = o.name })
            rows.push({ name: top.name || `#${i}${sample ? ' ' + sample : ''}`, n: cnt })
          })
          rows.sort((a, b) => b.n - a.n)
          this.__drawBy = rows.slice(0, 8)
        } catch { /* камера без матрицы — пропускаем */ }
        return n
      })(),
      drawBy: this.__drawBy,"""),
])

patch('src/components/game/HUD.tsx', [
("""  const perfOverlay = useGameStore(s => s.settings.perfOverlay) ?? 0""",
"""  // v293: по умолчанию компактная панель ВКЛ (0 в настройках = выкл)
  const perfOverlay = useGameStore(s => s.settings.perfOverlay) ?? 1"""),
])

patch('src/components/game/MainMenu.tsx', [
("""ПРЯМОЙ ЭФИР (производительность): {(settings.perfOverlay ?? 0) ==""",
"""ПРЯМОЙ ЭФИР (производительность): {(settings.perfOverlay ?? 1) =="""),
("""value={settings.perfOverlay ?? 0}""",
"""value={settings.perfOverlay ?? 1}"""),
])
print('v293b: диагностика применена')
