#!/usr/bin/env python3
# v254_apply_integration.py — одним проходом применяет правки v254
# «новое вместо старого» + «войти в модель»: заборы-модели (world.ts +
# game.ts), воксельные коллайдеры в putW, станция канатки-модель,
# возврат сухих веток-героев (nature.ts), деф модели станции (props.ts).
import re, sys

def patch(path, pairs):
    s = open(path, encoding='utf-8').read()
    for a, b in pairs:
        if a not in s:
            print(f'!! {path}: НЕ НАЙДЕНО: {a[:70]!r}'); sys.exit(1)
        s = s.replace(a, b, 1)
    open(path, 'w', encoding='utf-8').write(s)
    print('ok', path, len(pairs))

# ---------------- world.ts ----------------
patch('src/lib/game/world.ts', [
    ("export const NEW_SPOTS: { benches: BenchSpot[]; jacks: JackSpot[] } = { benches: [], jacks: [] }",
     "export const NEW_SPOTS: { benches: BenchSpot[]; jacks: JackSpot[]; fences: FenceSeg[] } = { benches: [], jacks: [], fences: [] }"),
    ("  NEW_SPOTS.jacks.length = 0\n",
     "  NEW_SPOTS.jacks.length = 0\n  NEW_SPOTS.fences.length = 0\n"),
    ("  style: 'concrete' | 'wood', gates: FenceGate[],\n): FenceSeg[] {",
     "  style: 'concrete' | 'wood', gates: FenceGate[], step = 3,\n): FenceSeg[] {"),
    ("    const n = Math.max(1, Math.round(len / 3))\n",
     "    const n = Math.max(1, Math.round(len / step))\n"),
    ("""    const mats = style === 'concrete' ? fenceMats : fenceWoodMats
    for (const s of planFence(cx, cz, R, style, gates)) {
      const m = new THREE.Mesh(boxGeo, mats[s.mat])""",
     """    const mats = style === 'concrete' ? fenceMats : fenceWoodMats
    // v254 «ЗАБОР-МОДЕЛЬ» (репорт: «интегрируй новые заборы вместо
    // старых»): бетонные плиты ПО-2 — модель fence_sf (game.ts ставит
    // одним InstancedMesh по NEW_SPOTS.fences), шаг 2.4 м = ширина
    // плиты; рёбра на узлах не нужны — у модели свои торцевые стойки.
    // Ворота (рамы + «шахматка») и коллайдеры остаются
    const glbFence = NEW_PROPS && style === 'concrete'
    for (const s of planFence(cx, cz, R, style, gates, glbFence ? 2.4 : 3)) {
      if (glbFence && s.mat === 'panel') {
        NEW_SPOTS.fences.push(s)
        if (s.col) colliders.push({ kind: 'box', cx: s.x, cz: s.z, y0: s.col.y0, y1: s.col.y1, hx: s.col.hx, hz: s.col.hz })
        continue
      }
      if (glbFence && s.mat === 'post' && s.sx < 0.4) continue
      const m = new THREE.Mesh(boxGeo, mats[s.mat])"""),
])

# ---------------- props.ts ----------------
s = open('src/lib/game/props.ts', encoding='utf-8').read()
m = re.search(r"^(\s*)\['carousel_sf',[^\n]*\n", s, re.M)
if not m: print('!! props.ts: нет carousel_sf'); sys.exit(1)
if 'gondola_station_sf' not in s:
    line = m.group(0)
    s = s.replace(line, line + f"{m.group(1)}['gondola_station_sf', 'ski_gondola_station.glb', 'buildings', 1],   // v254: станция канатки (Wilin_Amaurea CC-BY)\n", 1)
    open('src/lib/game/props.ts', 'w', encoding='utf-8').write(s)
print('ok props.ts')

# ---------------- nature.ts ----------------
s = open('src/lib/game/nature.ts', encoding='utf-8').read()
n1 = s.count("// { key: 'dry_branch_ph', file: 'dry_branch_ph.glb' },")
n2 = s.count("// { key: 'dead_branch', file: 'dead_branch.glb' },")
s = s.replace("// { key: 'dry_branch_ph', file: 'dry_branch_ph.glb' },", "{ key: 'dry_branch_ph', file: 'dry_branch_ph.glb' },   // v254: ВОЗВРАЩЕНА (репорт: «верни сухие ветки-герои»)")
s = s.replace("// { key: 'dead_branch', file: 'dead_branch.glb' },", "{ key: 'dead_branch', file: 'dead_branch.glb' },           // v254: ВОЗВРАЩЕНА (герой)")
open('src/lib/game/nature.ts', 'w', encoding='utf-8').write(s)
print('ok nature.ts', n1, n2)

# ---------------- game.ts ----------------
patch('src/lib/game/game.ts', [
    ("import { addCollidersToGrid } from './physics'\n",
     "import { addCollidersToGrid } from './physics'\nimport { voxelColliders, type VoxelDoor } from './voxelcollider'\n"),
    ("        const ENTERABLE_KEYS = new Set(['dacha_sf', 'logcabin_sf', 'shop_sf'])\n",
     """        const ENTERABLE_KEYS = new Set(['dacha_sf', 'logcabin_sf', 'shop_sf'])
        // v254 «ВОЙТИ В МОДЕЛЬ» (репорт: «почему я не могу зайти в новые дома
        // и в новые объекты — краны, экскаваторы, радиостанции, вышки»):
        // вместо глухой коробки по bbox — коллайдеры по РЕАЛЬНЫМ
        // треугольникам модели (voxelcollider.ts): проходы под кроной крана,
        // между ног вышки, под кроной АЗС, сквозь открытые ворота ангара.
        // У закрытых моделей вырезается дверной проём (VOXEL_DOOR)
        const VOXEL = new Set(['garages_sf', 'gasstation_sf', 'substation_sf', 'residential_sf', 'hangar_sf',
          'rural_house_sf', 'grain_elevator_sf', 'excavator_sf', 'crane_sf', 'bus_stop_sf', 'fire_lookout_sf',
          'watchtower_sf', 'watertower_sf', 'container_sf', 'an2_sf'])
        const VOXEL_DOOR: Record<string, VoxelDoor> = {
          garages_sf: { side: '+x', w: 3.2, h: 2.4 },          // ворота гаража (двери модели — +X)
          substation_sf: { side: '+z', w: 2.2, h: 2.2 },       // дверь +Z
          residential_sf: { side: '+z', w: 1.6, h: 2.2 },      // парадная +Z
          rural_house_sf: { side: '+z', w: 1.6, h: 2.2 },
          hangar_sf: { side: '+x', w: 6, h: 4 },               // ворота ангара
        }
        const vxStat: Record<string, number> = {}
"""),
    ("""            if (ENTERABLE.has(key)) {
              // v249.2 «обод» стен с дверным проёмом: стена +x из двух""",
     """            if (VOXEL.has(key)) {
              try {
                const vx = voxelColliders(b.group, { door: VOXEL_DOOR[key] })
                if (!vx.length) throw new Error('пусто')
                for (const v of vx) lateCols.push(v)
                vxStat[key] = vx.length
              } catch {
                // страховка — прежняя коробка по bbox
                const lim0 = 60
                lateCols.push({ kind: 'box', cx: cy.x, cz: cy.z, y0, y1, hx: Math.min(hx, lim0), hz: Math.min(hz, lim0) })
                vxStat[key] = -1
              }
            } else if (ENTERABLE.has(key)) {
              // v249.2 «обод» стен с дверным проёмом: стена +x из двух"""),
    ("""          console.log('[props] v254 новое вместо старого: скамеек', nb, 'из', this.world.newSpots.benches.length,""",
     """          // v254 ЗАБОР-МОДЕЛЬ: плиты ПО-2 (fence_sf) одним InstancedMesh.
          // Исходник — 5630 трисов на плиту (сеть из 2773 несшитых
          // лоскутов, декимация не берёт) × 320 плит = 1.8 млн трисов;
          // поэтому плита — плоский бокс с ТЕКСТУРОЙ и NORMAL-картой
          // модели (рельеф «ромбов» даёт нормаль-карта), 12 трисов на плиту
          let nf = 0
          if (this.world.newSpots.fences.length && worldPropReady('fence_sf')) {
            try {
              const proto = buildWorldProp('fence_sf', 0)
              const pg = proto!.group
              pg.updateMatrixWorld(true)
              const pb = new THREE.Box3().setFromObject(pg)
              const W0 = pb.max.x - pb.min.x, H0 = pb.max.y - pb.min.y, T0 = Math.max(0.08, pb.max.z - pb.min.z)
              let pm: THREE.Mesh | null = null
              pg.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh && !pm && mm.geometry?.attributes?.uv) pm = mm })
              if (pm) {
                const fg = new THREE.BoxGeometry(W0, H0, T0)
                fg.translate(0, H0 / 2, 0)
                // UV: линейная проекция (x, y) → (u, v) исходника, МНК по вершинам
                const pa = pm.geometry.attributes.position, uv = pm.geometry.attributes.uv
                const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], su = [0, 0, 0], sv = [0, 0, 0]
                const pv = new THREE.Vector3(), mw = pm.matrixWorld
                for (let i = 0; i < pa.count; i += 5) {
                  pv.fromBufferAttribute(pa, i).applyMatrix4(mw)
                  const f = [1, pv.x, pv.y]
                  for (let r = 0; r < 3; r++) {
                    su[r] += f[r] * uv.getX(i); sv[r] += f[r] * uv.getY(i)
                    for (let c = 0; c < 3; c++) S[r][c] += f[r] * f[c]
                  }
                }
                const det3 = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
                const solve3 = (rhs: number[]) => {
                  const d = det3(S)
                  if (Math.abs(d) < 1e-12) return [0, 1 / W0, 0]
                  const rep = (k: number) => S.map((row, r) => row.map((v, c) => (c === k ? rhs[r] : v)))
                  return [det3(rep(0)) / d, det3(rep(1)) / d, det3(rep(2)) / d]
                }
                const A = solve3(su), B = solve3(sv)
                const guv = fg.attributes.uv as THREE.BufferAttribute, gp = fg.attributes.position as THREE.BufferAttribute
                for (let i = 0; i < gp.count; i++) {
                  guv.setXY(i, A[0] + A[1] * gp.getX(i) + A[2] * gp.getY(i), B[0] + B[1] * gp.getX(i) + B[2] * gp.getY(i))
                }
                const im = new THREE.InstancedMesh(fg, pm.material, this.world.newSpots.fences.length)
                im.castShadow = true
                im.receiveShadow = true
                im.frustumCulled = false
                const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), xAxis = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3()
                for (const s of this.world.newSpots.fences) {
                  pos.set(s.x, s.y - s.sy / 2, s.z)
                  if (s.dir) q.setFromUnitVectors(xAxis, dir.set(s.dir[0], s.dir[1], s.dir[2]).normalize())
                  scl.set(s.sx / W0, s.sy / H0, 1)
                  mtx.compose(pos, q, scl)
                  im.setMatrixAt(nf++, mtx)
                }
                im.instanceMatrix.needsUpdate = true
                this.scene.add(im)
              }
            } catch (e) {
              console.warn('[props] v254 забор-модель не собрался:', (e as Error).message?.slice(0, 80))
            }
          }
          // v254 СТАНЦИЯ КАНАТКИ-МОДЕЛЬ (ski_gondola_station) у ГЛАВНОЙ
          // станции «Зенит»: павильон с опорой и шкивом ставится за
          // палубой (наружу от пролёта), длинной осью вдоль трассы.
          // Палуба со шкивом и КАБИНКИ старые остаются (на них ходит
          // канат и идёт посадка) — замена самой палубы требует
          // выверки по стыку каната, сделана в следующем заходе
          let gst = ''
          {
            const b = buildWorldProp('gondola_station_sf', 9)
            const cdx = CABLECAR.bx - CABLECAR.ax, cdz = CABLECAR.bz - CABLECAR.az
            const L = Math.hypot(cdx, cdz) || 1
            const ux = cdx / L, uz = cdz / L
            const px = CABLECAR.bx - ux * 14, pz = CABLECAR.bz - uz * 14
            const gy = meshY(px, pz)
            if (b && isFinite(gy)) {
              b.group.position.set(px, gy - 0.3, pz)
              b.group.rotation.y = Math.atan2(ux, uz) + Math.PI / 2
              this.scene.add(b.group)
              b.group.updateMatrixWorld(true)
              try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор без коллайдеров */ }
              gst = `павильон станции в (${px.toFixed(0)}, ${pz.toFixed(0)})`
            } else gst = 'модель станции не загрузилась'
          }
          console.log('[props] v254 забор-модель: плит', nf, 'из', this.world.newSpots.fences.length, '| канатка:', gst,
            '| воксельные коллайдеры:', JSON.stringify(vxStat))
          console.log('[props] v254 новое вместо старого: скамеек', nb, 'из', this.world.newSpots.benches.length,"""),
    ("import { loadProps, buildFerrisWheel, loadCityProps, buildWorldProp, loadWorldProps, getWorldPropClip } from './props'",
     "import { loadProps, buildFerrisWheel, loadCityProps, buildWorldProp, loadWorldProps, getWorldPropClip, worldPropReady } from './props'"),
])
print('ВСЁ ПРИМЕНЕНО')
