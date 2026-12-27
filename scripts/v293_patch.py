#!/usr/bin/env python3
# v293 «ГРАФИКА»: исправление побочных эффектов v292 + GPU-оптимизации
# без потери вида. Каждый патч assert-ится — скрипт либо применяет всё,
# либо падает с понятной причиной.
import re, sys

def patch(path, pairs):
    s = open(path, encoding='utf-8').read()
    for i, (old, new) in enumerate(pairs):
        if old not in s:
            print(f'!!! {path}: патч #{i+1} не найден:\n{old[:160]}')
            sys.exit(1)
        s = s.replace(old, new, 1)
    open(path, 'w', encoding='utf-8').write(s)
    print(f'ok  {path}: {len(pairs)} патчей')

# ---------------------------------------------------------------- world.ts
# v292 кэшировал высоту по ячейкам 4×4 м: первый запрос в ячейке задавал
# высоту ВСЕМ точкам ячейки → на склонах игрок мог парить/проваливаться
# до ~2 м (регресс «проваливание», который уже чинили). Возвращаем
# ТОЧНУЮ математику; остаётся только бесплатный bbox-предфильтр городов.
patch('src/lib/game/world.ts', [
("""export function terrainHeight(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0
  const gx = Math.floor(x / TH_CELL), gz = Math.floor(z / TH_CELL)
  const key = gx * 1000003 + gz
  const c = thCache.get(key)
  if (c !== undefined) return c
  const v = terrainHeightRaw(x, z)
  if (thCache.size > 400000) thCache.clear()
  thCache.set(key, v)
  return v
}""",
"""export function terrainHeight(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0
  return terrainHeightRaw(x, z)
}"""),
("""const TH_CELL = 4
const thCache = new Map<number, number>()
""", """// v293: сеточный кэш высот убран (округлял высоту по ячейкам 4 м)
"""),
])

# ----------------------------------------------------------------- bots.ts
# v292 возвращался из syncMesh раньше времени для ботов дальше 150 м —
# вместе с анимацией пропадало и затухание вспышки на дуле: у дальнего
# бота вспышка могла зависнуть навсегда. Теперь гейтится только скелет.
patch('src/lib/game/bots.ts', [
("""    {
      const adx = bot.pos.x - this.playerPos.x
      const adz = bot.pos.z - this.playerPos.z
      if (adx * adx + adz * adz > 150 * 150) return
    }
""",
"""    const adx = bot.pos.x - this.playerPos.x
    const adz = bot.pos.z - this.playerPos.z
    const animFar = adx * adx + adz * adz > 150 * 150
"""),
("""    if (soldier) {
      updateSoldierAnim(bot, soldier, dt)
      bot.speedNow = Math.max(0, bot.speedNow - dt * 8)""",
"""    if (soldier) {
      if (!animFar) updateSoldierAnim(bot, soldier, dt)
      bot.speedNow = Math.max(0, bot.speedNow - dt * 8)"""),
])

# ---------------------------------------------------------- vehicles3d.ts
# Части кузова — отдельный меш на каждую ноду GLB с клоном материала
# (15-20 вызовов рисования на машину, ×50 машин, ×2 в проходе теней).
# Сливаем части с ОДНИМ исходным материалом в один меш: тот же материал,
# та же геометрия, те же вершины → картинка идентична, вызовов меньше.
patch('src/lib/game/vehicles3d.ts', [
("""export interface VehProto {""",
"""import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** v293: клон материала → исходный материал GLB (части с одним
 *  исходным материалом можно слить в один меш без смены вида) */
const cloneToSrc = new WeakMap<THREE.Material, THREE.Material>()

export interface VehProto {"""),
("""  const out = src.clone()
  const std = out as unknown as { map?: THREE.Texture | null }""",
"""  const out = src.clone()
  cloneToSrc.set(out, src)
  const std = out as unknown as { map?: THREE.Texture | null }"""),
("""  for (const p of parts) if (!cand.includes(p)) bodyParts.push({ geo: p.geo, mat: p.mat })
""",
"""  for (const p of parts) if (!cand.includes(p)) bodyParts.push({ geo: p.geo, mat: p.mat })

  // v293 «МЕНЬШЕ ВЫЗОВОВ»: слить части кузова с общим исходным
  // материалом. Группировка — по ИСХОДНОМУ материалу (клоны разные,
  // но рисуют одинаково) + по набору атрибутов и наличию индекса
  // (mergeGeometries требует одинаковых). Нужен материал (прозрачное
  // стекло и т.п.) остаётся своим мешем — порядок и вид не меняются
  const groups = new Map<string, typeof bodyParts>()
  for (const p of bodyParts) {
    const src = cloneToSrc.get(p.mat) ?? p.mat
    const sig = src.uuid + '|' + (p.geo.index ? 'i' : 'n') + '|'
      + Object.keys(p.geo.attributes).sort().join(',')
    let g = groups.get(sig)
    if (!g) { g = []; groups.set(sig, g) }
    g.push(p)
  }
  const merged: VehProto['bodyParts'] = []
  for (const g of groups.values()) {
    if (g.length < 2) { merged.push(...g); continue }
    const geo = mergeGeometries(g.map(p => p.geo), false)
    if (geo) merged.push({ geo, mat: g[0].mat })
    else merged.push(...g)   // разнобой атрибутов — оставляем как было
  }
  bodyParts.length = 0
  bodyParts.push(...merged)
"""),
])

# ------------------------------------------------------------- vehicles.ts
# Колёса дальше 220 м — 2 пикселя: неразличимы. Прячем только колёса,
# кузов остаётся (машина не исчезает — меняется лишь число вызовов).
patch('src/lib/game/vehicles.ts', [
("""      v.mesh.visible = vehVis
""",
"""      v.mesh.visible = vehVis
      // v293: колёса дальше 220 м (~2 пикселя) не рисуем — кузов на месте
      if (vehVis) {
        const wheelVis = v.occupied || pvx * pvx + pvz * pvz < 220 * 220
        for (const w of v.wheels) w.visible = wheelVis
      }
"""),
])

# ----------------------------------------------------------------- game.ts
# preserveDrawingBuffer держал копию каждого кадра для фото-режима,
# код которого в игре уже отсутствует → копия était бессмысленной.
patch('src/lib/game/game.ts', [
("""      // v268 «ФОТОРЕЖИМ»: toBlob([P]) требует, чтобы буфер цвета
      // жил после presenter'а; без флага канвас отдаёт ПУСТОЙ png
      preserveDrawingBuffer: true,""",
"""      // v293: preserveDrawingBuffer выключен — код фото-снимка ([P])
      // в игре отсутствует, а флаг заставлял окно хранить копию
      // каждого кадра. Если снимки вернутся — рендерить кадр прямо
      // перед toBlob в той же задаче
      preserveDrawingBuffer: false,"""),
("""  /** v212: имя GPU из UNMASKED_RENDERER_WEBGL — для HUD */
  private gpuInfo = ''""",
"""  /** v212: имя GPU из UNMASKED_RENDERER_WEBGL — для HUD (v293: читает
   *  и панель сбоя движка в GameShell) */
  gpuInfo = ''"""),
])
print('v293: все патчи применены')
