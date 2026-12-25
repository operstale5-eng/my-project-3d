#!/usr/bin/env python3
# v258_remove_v256_lights.py — СНЯТЬ фары/аварийки/дрифт с транспорта
# (репорт юзера: «убери фары и т.е. которые ты сделал для транспорта
#  я этого не хотел выглядит жутко и не играбельно»).
# Убираем: тумблер H+SpotLight фар, светящиеся чехлы, аварийки при
# ударе/HP, лёгкий дрифт при газе. ОСТАЁТСЯ: фонарик L (v33, был до),
# обычная физика, зона видимости света ботов без ×1.5.
import sys, re

def patch(path, pairs, opt=()):
    s = open(path, encoding='utf-8').read()
    n = 0
    for a, b in pairs:
        if a not in s:
            print(f'!! {path}: НЕ НАЙДЕНО: {a[:80]!r}'); sys.exit(1)
        s = s.replace(a, b, 1); n += 1
    for a, b in opt:
        if a in s: s = s.replace(a, b, 1); n += 1
    open(path, 'w', encoding='utf-8').write(s)
    print('ok', path, n)

# ============ GameShell.tsx: тумблер H ============
patch('src/components/game/GameShell.tsx', [
    ("""      // v256 «ФАРЫ»: H — тумблер фар за рулём (две фары, чехлы
      // светятся; ночью демаскирует ×1.5)
      if (e.code === 'KeyH' && !e.repeat) {
        const label = g.toggleHeadlights()
        if (label) {
          setPickupToast(label)
          if (toastTimer.current) clearTimeout(toastTimer.current)
          toastTimer.current = setTimeout(() => setPickupToast(null), 1600)
        }
      }
""", """      // v258: фары транспорта СНЯТЫ по репорту юзера («выглядит
      // жутко и не играбельно») — тумблер H удалён вместе с фарами
"""),
])

# ============ HUD.tsx: бейджи ФАРЫ ВКЛ и подсказка H ============
patch('src/components/game/HUD.tsx', [
    ("""            {/* v256 «ФАРЫ/АВАРИЙКИ» */}
            {hud.vehicleHeadlights && <span className="text-[10px] text-sky-200 font-bold bg-sky-900/40 border border-sky-400/40 px-1.5 py-0.5 rounded tracking-wider">ФАРЫ ВКЛ</span>}
""", """            {/* v258: бейдж фар снят (фары убраны по репорту юзера) */}
"""),
    ("""            F — ВЫЙТИ · SPACE — ТОРМОЗ · H — ФАРЫ{hud.vehicleFuelMax > 0 ? ' · G — ЗАПРАВКА' : ''}""",
     """            F — ВЫЙТИ · SPACE — ТОРМОЗ{hud.vehicleFuelMax > 0 ? ' · G — ЗАПРАВКА' : ''}"""),
])

# ============ game.ts: поля, метод, блок обновления, HUD-поле ============
patch('src/lib/game/game.ts', [
    # поля класса
    ("""  // ---- v256 «ФАРЫ» ----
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
  private hazardMats: { mat: THREE.MeshLambertMaterial; base: number; bright: number }[] = []
""",
     """  // v258: фары/аварийки транспорта СНЯТЫ по репорту юзера
  // («выглядит жутко и не играбельно»): v256-блоки удалены
"""),
    # метод toggleHeadlights
    ("""  /** v256 «ФАРЫ»: тумблер H за рулём. Две фары по 620 кд, 26 м —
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

""",
     ""),
])

# блок апдейта фар/авариеk (8598-8652) — целиком; и HUD-поле
src = open('src/lib/game/game.ts', encoding='utf-8').read()
a = src.index('    // v35 «ИСКАТЕЛЬ»: ФАРА-ПРОЖЕКТОР «БАРСА» — конус с крыши кабины')
b = src.index('    // (1600 кд, 190 м, шире фонарика), смотрит куда водитель вертит')
block = src[a:b]
# внутри блока: заголовок-комментарий v35 остаётся, v256-часть уходит.
# Найдём v256-подблок: от '{\n      const drv = this.player.driving' после «============»
# до конца цикла машин '    }\n\n' перед '    // (1600 кд'
import re
m = re.search(r"\n    // =+\n    // v256[^\n]*\n(?:.*?\n)*?    \}\n(?=\n    // \(1600)", src[a:b+a.count('x')*0+0]) if False else None
# проще: заменить строку-заголовок и v256-блок в найденном диапазоне по маркерам
blk_start = block.index('    // ============================================================')
blk_end = block.index('    // (1600 кд')
# v256-блок начинается со второй линии ==== после комментария v35:
lines = block.split('\n')
# найдём индекс строки '// v256 «ФАРЫ + АВАРИЙКИ»'
i256 = next(i for i, l in enumerate(lines) if 'v256 «ФАРЫ + АВАРИЙКИ»' in l)
# конец: последняя '    }' перед концом блока (после цикла машин)
# блок v256 завершается строкой '    }' непосредственно перед '    // (1600 кд'
iend = next(i for i, l in enumerate(lines) if l.strip() == '//' + ' пусто') if False else None
# фактический конец: найдём индекс строки с 'for (const m of mats.haz)' и от неё +3
ihaz = next(i for i, l in enumerate(lines) if 'for (const m of mats.haz)' in l)
# после ihaz: '      }' , '    }' — конец v256-блока
close_i = ihaz + 1
while lines[close_i].strip() not in ('}', ''):
    close_i += 1
# v35-заголовок (первые 2 строки до первого =====)
head_end = next(i for i, l in enumerate(lines) if '====' in l)
new_block_lines = lines[:head_end]  # v35 заголовок
new_block_lines.append('    // ============================================================')
new_block_lines.append('    // v258: блок фар/авариеk v256 СНЯТ по репорту юзера;')
new_block_lines.append('    // фара-искатель «БАРСА» (ниже) осталась как была')
new_block = '\n'.join(new_block_lines) + '\n'
src = src[:a] + new_block + src[a + block.index('    // (1600 кд'):]
# HUD-поле vehicleHeadlights: false
src = src.replace('      vehicleHeadlights: !!(drv && drv.headlights),', '      vehicleHeadlights: false,   // v258: фары сняты', 1)
open('src/lib/game/game.ts', 'w', encoding='utf-8').write(src)
print('ok game.ts блок апдейта фар удалён')

# ============ vehicles.ts ============
patch('src/lib/game/vehicles.ts', [
    # поля интерфейса
    ("""  // v256 «ФАРЫ»: фары включены (тумблер H в game.ts; свет — в
  // game.ts, 2 SpotLight). Здесь — состояние + яркие чехлы фар
  headlights?: boolean
  /** v256 «АВАРИЙКИ»: сек до конца мигания (>0 — мигаем) */
  hazardT?: number
  /** v256 «ДРИФТ»: пробуксовка ведущих при газе в повороте 0..1 */
  wheelSpinK?: number
""",
     """  // v258: поля фар/авариеk/дрифта v256 сняты (репорт юзера)
"""),
    # хук onVehicleBump — объявление
    ("""  /** v256 «АВАРИЙКИ»: машина ударилась (impact — сила) — game.ts
   *  зажигает поворотники (материалы) и слышит щелчок */
  onVehicleBump?: (v: Vehicle, impact: number) => void
""",
     ""),
    # чехлы фар (весь блок) — заменить на пустоту
    ("""    // v256 «ФАРЫ/АВАРИЙКИ»: светящиеся чехлы на бампере. У GLB-машин
    // свои фары в текстуре — наши точки чуть ПОВЕРХ бампера (0.03 м
    // от кромки), читаются и днём. Материалы — ОБЩИЕ на машину (2
    // фар + 4 поворотника): game.ts переключает emissive, не трогая
    // геометрию. Водный транспорт и санки — без фар (лодки/санки)
    {
""",
     """    // v258: светящиеся чехлы фар/поворотников СНЯТЫ (репорт юзера)
    if (false) {
"""),
    # аварийки при чиркане
    ("""              // v256 «АВАРИЙКИ»: жёсткое чирканье на скорости — тоже удар
              if (Math.abs(v.speed) > 7) {
                v.hazardT = 6
                this.hooks?.onVehicleBump?.(v, Math.abs(v.speed) * 0.7)
              }
""",
     ""),
    # аварийки при лобовом
    ("""              // v256 «АВАРИЙКИ»: лобовой удар — поворотники на 6 с
              v.hazardT = 6
              this.hooks?.onVehicleBump?.(v, impact)
""",
     ""),
    # тикер hazardT
    ("""      // v256 «АВАРИЙКИ»: таймер мигания тикает всегда (в т.ч. пустая
      // машина катится после удара — поворотники мигают, как в жизни)
      if ((v.hazardT ?? 0) > 0) v.hazardT = Math.max(0, (v.hazardT ?? 0) - dt)
""",
     ""),
    # дрифт-блок — выхолостить (оставить физику, убрать срыв кормы)
    ("""        {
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
        }
""",
     """        // v258: лёгкий дрифт при газе СНЯТ (репорт юзера: «не хотел»);
        // затухание прежнего driftYaw оставлено, чтобы машинам после
        // обновления не таскало корму
        v.driftYaw = (v.driftYaw ?? 0) * Math.exp(-dt * 4)
"""),
])

# ============ vehicles3d.ts: перенос чехлов при апгрейде GLB ============
patch('src/lib/game/vehicles3d.ts', [
    ("""    // v256: сохранить фары/поворотники (userData.hlMats + их меши) —
    // clear() сносит всё; переустановим после сборки
    const hlMats = (e.mesh.userData as { hlMats?: { head: THREE.MeshLambertMaterial[]; haz: THREE.MeshLambertMaterial[] } }).hlMats
    const lightMeshes = hlMats ? e.mesh.children.filter(c => c.type === 'Mesh' && ((c as THREE.Mesh).material as THREE.Material).type === 'MeshLambertMaterial') : []
    e.mesh.clear()
    for (const ch of [...built.group.children]) e.mesh.add(ch)
    e.mesh.position.copy(pos)
    e.mesh.rotation.y = yaw
    e.mesh.visible = true
    // v256: вернуть чехлы фар/поворотников на GLB-кузов
    if (hlMats) {
      for (const lm of lightMeshes) e.mesh.add(lm)
      ;(e.mesh.userData as { hlMats?: unknown }).hlMats = hlMats
    }
""",
     """    e.mesh.clear()
    for (const ch of [...built.group.children]) e.mesh.add(ch)
    e.mesh.position.copy(pos)
    e.mesh.rotation.y = yaw
    e.mesh.visible = true
    // v258: чехлы фар/поворотников сняты — переносить нечего
"""),
])
print('ВСЁ: скрипт удаления готов')
