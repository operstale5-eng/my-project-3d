// АВТОГЕНЕРИРОВАНО scripts/v249_3_sfview_build.py из game.ts — не править руками
import * as THREE from 'three'
import { terrainHeight, NATURE_SPOTS, BUSH_SPOTS, FISHING_SPOTS, ICICLE_HOMES, collidersNear, waterSurfaceAt, ROAD_AXES, distToSeg2D, TOWNS_LAYOUT, type WorldData } from '../../src/lib/game/world'
import { isWinter } from '../../src/lib/game/winter'
import { addCollidersToGrid } from '../../src/lib/game/physics'
import { buildWorldProp, getWorldPropClip } from '../../src/lib/game/props'

export type Host = {
  scene: THREE.Scene
  world: WorldData
  xmasTrees: { x: number; z: number; h: number; g: THREE.Group }[]
  pumpjackMixer: THREE.AnimationMixer | null
  sfMixers: THREE.AnimationMixer[]
  sfFlyers: { obj: THREE.Object3D; cx: number; cz: number; y: number; r: number; w: number; ph: number; face: number }[]
  sfT: number
  rand: () => number
}

function mulberryRandom(seed: number): () => number {
  let t = seed
  return function () {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export function placeAll(host: Host) {
  const meshY = host.world.meshHeight
        const ENTERABLE = new Set(['dacha_sf', 'logcabin_sf', 'shop_sf'])
        const ENTER_DOOR_Z = new Set(['shop_sf'])
        const TOWER = new Set(['lighthouse_sf', 'watertower_sf', 'radiotower_sf', 'watchtower_sf',
          'crane_sf', 'pumpjack_sf', 'fire_lookout_sf', 'radiotelescope_sf'])
        const CYL = new Set(['xmas_decorated_sf'])
        const BIG = new Set(['garages_sf', 'gasstation_sf', 'substation_sf', 'residential_sf', 'grain_elevator_sf',
          'ski_gondola_sf', 'industrial_sf', 'farm_set_sf', 'an2_sf', 'shop_sf'])
        const SOLID = new Set([...ENTERABLE, ...TOWER, 'excavator_sf', 'hangar_sf',
          'container_sf', 'snowmobile_sf', 'handcar_sf', 'oil_barrel_sf', 'tent_military_sf',
          'beach_kit_sf', 'fence_sf', 'bus_stop_sf', 'garages_sf', 'gasstation_sf', 'substation_sf',
          'residential_sf', 'grain_elevator_sf', 'old_pier_sf', 'snowman_sf', 'cones_sf', 'dnepr_sf',
          'fisher_boat_sf', 'an2_sf', 'ski_gondola_sf', 'vault_door_sf', 'furniture_sf', 'industrial_sf',
          'farm_set_sf', 'meteo_sf', 'carousel_sf', 'xmas_decorated_sf', 'rock_snow_sf'])
        const lateCols: Parameters<typeof addCollidersToGrid>[0] = []
        // v249.3: паспорт поставленных моделей для живого зонда
        // (window.__sf249_3): вода/уклон/дорога/наложение на статику
        const sfList: { key: string; x: number; z: number; y: number; hx: number; hz: number; warn: string }[] = []
        const staticXZ: number[] = []
        for (const m of host.world.staticMeshes) {
          const p = m.getWorldPosition(new THREE.Vector3())
          staticXZ.push(p.x, p.z)
        }
        type PutOpt = { y?: number; dry?: boolean; rx?: number; sink?: number; anim?: boolean; shell?: boolean; slab?: boolean }
        const putW = (key: string, x: number, z: number, height: number, yaw = 0, opt: PutOpt = {}): boolean => {
          const g = meshY(x, z)
          if (!isFinite(g)) return false
          if (opt.dry && waterSurfaceAt(x, z) !== null) return false
          const b = buildWorldProp(key, height)
          if (!b) return false
          const y = opt.y ?? g
          b.group.position.set(x, y - (opt.sink ?? 0.15), z)
          b.group.rotation.y = yaw
          if (opt.rx) b.group.rotation.x = opt.rx
          host.scene.add(b.group)
          if (opt.slab) {
            // v249.3: мебельный набор стоит на чёрной плите-подставке
            // (диорама) — снимаем плиту, предметы опускаем на землю
            b.group.updateMatrixWorld(true)
            const gb = new THREE.Box3().setFromObject(b.group)
            const gs = gb.getSize(new THREE.Vector3())
            const drop: THREE.Object3D[] = []
            b.group.traverse(o => {
              const m = o as THREE.Mesh
              if (!m.isMesh) return
              const ms = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3())
              if (ms.y < gs.y * 0.2 && ms.x > gs.x * 0.8 && ms.z > gs.z * 0.8) drop.push(m)
            })
            for (const m of drop) m.parent?.remove(m)
            if (drop.length) {
              b.group.updateMatrixWorld(true)
              const fb = new THREE.Box3().setFromObject(b.group)
              b.group.position.y -= Math.max(0, fb.min.y - (y - (opt.sink ?? 0.15)))
            }
          }
          // анимированные (карусель «Take 001», дверь «loop») — клип
          // из прототипа (клоны три.js не переносят анимации)
          if (opt.anim) {
            const clip = getWorldPropClip(key)
            if (clip) { const mx = new THREE.AnimationMixer(b.group); mx.clipAction(clip).play(); host.sfMixers.push(mx) }
          }
          if (SOLID.has(key)) {
            b.group.updateMatrixWorld(true)
            const bb = new THREE.Box3().setFromObject(b.group)
            const sz = bb.getSize(new THREE.Vector3())
            const cy = bb.getCenter(new THREE.Vector3())
            const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
            const hx = (sz.x * cos + sz.z * sin) / 2
            const hz = (sz.x * sin + sz.z * cos) / 2
            const y0 = Math.min(bb.min.y, y - 0.2), y1 = bb.max.y
            // v249.3: паспорт (уклон под подошвой, вода, дорога, статики)
            {
              let lo = Infinity, hi = -Infinity, wet = 0
              for (const [sx, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] as [number, number][]) {
                const px = x + sx * hx, pz = z + sz2 * hz
                const h = meshY(px, pz)
                if (isFinite(h)) { lo = Math.min(lo, h); hi = Math.max(hi, h) }
                if (waterSurfaceAt(px, pz) !== null) wet++
              }
              let road = Infinity
              for (const r of ROAD_AXES) {
                const d = distToSeg2D(x, z, r.ax, r.az, r.bx, r.bz)
                if (d < road) road = d
              }
              let over = 0
              const rr = Math.max(hx, hz)
              for (let i = 0; i < staticXZ.length; i += 2) {
                const dx = staticXZ[i] - x, dz = staticXZ[i + 1] - z
                if (dx * dx + dz * dz < rr * rr && Math.abs(dx) < hx && Math.abs(dz) < hz) over++
              }
              let own = 0
              for (const c of collidersNear(x, z)) {
                const q = c as { cx: number; cz: number; hx?: number; hz?: number; r?: number }
                const ex = q.hx ?? q.r ?? 0, ez = q.hz ?? q.r ?? 0
                if (Math.abs(q.cx - x) < ex && Math.abs(q.cz - z) < ez) own++
              }
              const warn: string[] = []
              if (!Number.isFinite(lo)) warn.push('нет земли')
              if (wet) warn.push(`вода ${wet}/5`)
              if (hi - lo > 1.2) warn.push(`уклон ${(hi - lo).toFixed(1)} м`)
              if (road < rr + 3.5) warn.push(`дорога ${road.toFixed(0)} м`)
              if (over > 3) warn.push(`статика ${over}`)
              if (own > 0) warn.push(`коллайдер ${own}`)
              sfList.push({ key, x, z, y: bb.min.y, hx, hz, warn: warn.join(', ') })
            }
            if (opt.shell) {
              // v249.3: наружная ОБОЛОЧКА интерьера магазина (в GLB только
              // пол, прилавок и стеллажи — ни стен, ни потолка): 4 стены
              // с проёмом-дверью 2.4 м в стене +z и плоская крыша со
              // свесом; стены — снаружи bbox интерьера (только yaw = 0)
              const T = 0.3, cx0 = (bb.min.x + bb.max.x) / 2, cz0 = (bb.min.z + bb.max.z) / 2
              const hw = (bb.max.x - bb.min.x) / 2, hd = (bb.max.z - bb.min.z) / 2
              const base = y - (opt.sink ?? 0.15), top = bb.max.y + 0.5, wh = top - base
              const door = 1.2
              const yc = base + wh / 2
              const mat = new THREE.MeshStandardMaterial({ color: 0xa79c88, roughness: 0.92 })
              const roofMat = new THREE.MeshStandardMaterial({ color: 0x4e5357, roughness: 0.85 })
              const slab = (w: number, h: number, d: number, px: number, py: number, pz: number, m: THREE.Material) => {
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
                mesh.position.set(px, py, pz)
                mesh.castShadow = true
                mesh.receiveShadow = true
                host.scene.add(mesh)
              }
              slab(2 * hw + 2 * T, wh, T, cx0, yc, cz0 - hd - T / 2, mat)                     // −z
              slab(T, wh, 2 * hd, cx0 - hw - T / 2, yc, cz0, mat)                              // −x
              slab(T, wh, 2 * hd, cx0 + hw + T / 2, yc, cz0, mat)                              // +x
              slab(hw - door, wh, T, cx0 + (hw + door) / 2, yc, cz0 + hd + T / 2, mat)         // +z, справа от двери
              slab(hw - door, wh, T, cx0 - (hw + door) / 2, yc, cz0 + hd + T / 2, mat)         // +z, слева от двери
              slab(2 * door, wh - 2.3, T, cx0, top - (wh - 2.3) / 2, cz0 + hd + T / 2, mat)   // перемычка над дверью
              slab(2 * hw + 2 * T + 1.4, 0.3, 2 * hd + 2 * T + 1.4, cx0, top + 0.15, cz0, roofMat) // крыша
            }
            if (ENTERABLE.has(key)) {
              // v249.2 «обод» стен с дверным проёмом: стена +x из двух
              // кусков вокруг проёма 2.2 м по центру, остальные 3 глухие;
              // в локальных осях модели (yaw учтён поворотом координат)
              const rot = (lx: number, lz: number): [number, number] =>
                [x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
                 z - lx * Math.sin(yaw) + lz * Math.cos(yaw)]
              const H = 0.15                       // полутолщина стены
              const doorW = 1.1                    // полуширина проёма
              const wall = (cx0: number, cz0: number, lx: number, lz: number) => {
                const [wx, wz] = rot(cx0, cz0)
                // OBB-стенка → консервативная AABB по проекциям
                const ax = Math.abs(lx), az = Math.abs(lz)
                lateCols.push({
                  kind: 'box', cx: wx, cz: wz, y0, y1,
                  hx: (ax * cos + az * sin) / 2 + H, hz: (ax * sin + az * cos) / 2 + H,
                })
              }
              // стена +x с дверью: дверь в ТОРЦЕ (проём по z от
              // -doorW до +doorW, эффект. ширина 1.9 м), два куска
              // по бокам от неё, ЛЕЖАТ на грани +x
              if (ENTER_DOOR_Z.has(key)) {
                // v249.3: дверь в стене +z — два куска вдоль x по
                // бокам проёма, остальные три стены глухие
                wall((doorW + hx) / 2, hz - H / 2, hx - doorW, 2 * H)     // +z, справа
                wall(-(doorW + hx) / 2, hz - H / 2, hx - doorW, 2 * H)    // +z, слева
                wall(hx - H / 2, 0, 2 * H, 2 * hz)                        // +x
                wall(-(hx - H / 2), 0, 2 * H, 2 * hz)                     // −x
                wall(0, -(hz - H / 2), 2 * hx, 2 * H)                     // −z
              } else {
                wall(hx - H / 2, (doorW + hz) / 2, 2 * H, hz - doorW)   // +x, дальняя часть
                wall(hx - H / 2, -(doorW + hz) / 2, 2 * H, hz - doorW)  // +x, ближняя часть
                wall(0, hz - H / 2, 2 * hx, 2 * H)        // +z
                wall(0, -(hz - H / 2), 2 * hx, 2 * H)     // −z
                wall(-(hx - H / 2), 0, 2 * H, 2 * hz)     // −x
              }
            } else if (TOWER.has(key)) {
              // v249.2 нога-цилиндр: к вышке можно подойти вплотную
              lateCols.push({
                kind: 'cylinder', cx: x, cz: z, y0, y1,
                r: Math.max(0.8, Math.min(hx, hz) * 0.35),
              })
            } else if (CYL.has(key)) {
              // v249.3: ёлка — ствол-цилиндр, крона не блокирует
              lateCols.push({
                kind: 'cylinder', cx: x, cz: z, y0, y1,
                r: Math.max(0.35, Math.min(hx, hz) * 0.12),
              })
            } else {
              const lim = BIG.has(key) ? 60 : 6
              lateCols.push({
                kind: 'box', cx: cy.x, cz: cy.z, y0, y1,
                hx: Math.min(hx, lim), hz: Math.min(hz, lim),
              })
            }
          }
          return true
        }
        let n = 0
        // 15.2 МАЯК «РУМБ» — детальный скан РЯДОМ с процедурным
        // (не сносим коллайдеры/луч/посадку катера — новая башня
        // стоит на берегу в 26 м к югу, как «старый маяк»)
        if (putW('lighthouse_sf', -768, -135 + 26, 24, 0.4)) n++
        // 16.1 ВОДОНАПОРНАЯ БАШНЯ — у АРТЕЗИАНА (процедурная стоит
        // на -30,-360; SF-скан на восточной окраине Лугового)
        if (putW('watertower_sf', -38, -348, 16, 0.2)) n++
        // 18.1 РАДИОВЫШКА — «ГОРИЗОНТ» (225, 50)
        if (putW('radiotower_sf', 213, 78, 30, 0.9)) n++
        // 19.1 КАРАУЛКА — юго-восточный угол ТЮРЬМЫ «ЮЖНАЯ» (-60, 620)
        if (putW('watchtower_sf', -36, 588, 11, 2.4)) n++
        // 24.1 КАЧАЛКА-АНИМАЦИЯ — нефтепромысел (60, 360): качает!
        {
          const b = buildWorldProp('pumpjack_sf', 7)
          const y = meshY(60 + 14, 360 - 10)
          if (b && isFinite(y)) {
            b.group.position.set(60 + 14, y - 0.15, 360 - 10)
            host.scene.add(b.group)
            // v249.1: коробка-коллайдер (низ качалки — тумба)
            b.group.updateMatrixWorld(true)
            const bb = new THREE.Box3().setFromObject(b.group)
            const cy = bb.getCenter(new THREE.Vector3())
            const sz = bb.getSize(new THREE.Vector3())
            lateCols.push({ kind: 'box', cx: cy.x, cz: cy.z, y0: bb.min.y, y1: bb.min.y + 1.2, hx: Math.min(sz.x / 2, 6), hz: Math.min(sz.z / 2, 6) })
            // анимация качания: клип из GLB (запускается сразу)
            const mixer = new THREE.AnimationMixer(b.group)
            // у клонов три.js анимации не переносятся — берём из прототипа
            const proto = getWorldPropClip('pumpjack_sf')
            if (proto) { mixer.clipAction(proto).play(); host.pumpjackMixer = mixer }
            n++
          }
        }
        // 25.2 ПОРТОВЫЙ КРАН — порт «ЗАТОН» (540, 100): у причала
        if (putW('crane_sf', 502, 120, 26, -0.6)) n++
        // 26.2 ЭКСКАВАТОР — карьер «ГЛУБИННЫЙ» (-455, -75): на уступе
        if (putW('excavator_sf', -437, -17, 6.5, 2.1)) n++
        // 28.1 АНГАР — аэродром «БЕРЁЗА» (560, -80): у ВПП
        if (putW('hangar_sf', 470, -52, 12, 1.57)) n++
        // 39.1 СРУБ — пионерлагерь «ВЁСНА»: корпуса (брёвнышки)
        // 14.2 ДАЧА — «Деревенские дома»: 3 дачи по деревням
        for (const [i, tn] of ['ЛУГОВОЕ', 'КАМЕНКА', 'ДУБКИ'].entries()) {
          const t = host.world.towns.find(tw => tw.name === tn)
          if (!t) continue
          const a = i * 2.1 + 0.7
          const dx = Math.cos(a) * (t.radius * 0.7), dz = Math.sin(a) * (t.radius * 0.7)
          if (i === 0 ? putW('logcabin_sf', t.x + dx + 6, t.z + dz - 10, 6.5, a) : putW('dacha_sf', t.x + dx, t.z + dz, 7, a)) n++
        }
        // 47.1 КОНТЕЙНЕРЫ — порт «ЗАТОН»: стопка 2+1
        if (putW('container_sf', 545.1, 122.6, 5.9, 0.3)) n++
        if (putW('container_sf', 560, 118, 5.9, 0.33)) n++
        if (putW('container_sf', 574.9, 113.4, 5.9, 0.28)) n++
        // 32.2 ЗАБОР ПО-2 — по периметру БАЗЫ «ЩИТ» (углы)
        {
          const sh = host.world.towns.find(tw => tw.name.includes('ЩИТ'))
          if (sh) {
            for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
              if (putW('fence_sf', sh.x + fx * 34, sh.z + fz * 34, 2.5, fx > 0 ? 0.785 : -2.356)) n++
            }
          }
        }
        // 41.1 СНЕГОХОД — у ФАКЕЛА (498, -235): стоит во дворе вышки
        if (putW('snowmobile_sf', 498 + 8, -235 + 6, 2.2, 1.2)) n++
        // 46.4 ДРЕЗИНА — разъезд «ПОЛДЕНЬ» (-60, 442): на путях
        if (putW('handcar_sf', -60 - 6, 442 + 3, 3.2, 1.15)) n++
        // 3.1 ГИРЛЯНДА Fairy Lights — на ёлках площадей (зима).
        // v249.1 ФИКС «СЛИШКОМ БОЛЬШИЕ ЛАМПЫ» (репорт со скрином):
        // было height = t.h*1.05 → растяжка дуги 0.63 м на 10 м =
        // лампы с голову. Теперь РЕАЛЬНЫЙ масштаб уличной гирлянды:
        // дуга ~4.6 м, лампы ~5-7 см. Ставим ПРОЗРАЧНО над ёлкой
        // (y + 0.55·h), дуга обнимает крону
        if (host.xmasTrees.length > 0) {
          const heroesTrees = host.xmasTrees.filter(t => t.h > 8).slice(0, 6)
          for (const t of heroesTrees) {
            const b = buildWorldProp('fairy_lights_sf', 0)   // 0 = масштаб исходника
            const y = meshY(t.x, t.z)
            if (b && isFinite(y)) {
              b.group.position.set(t.x, y + t.h * 0.55, t.z)
              b.group.rotation.y = Math.random() * Math.PI
              host.scene.add(b.group)
              n++
            }
          }
        }
        // 76.1/76.2 ПЛЯЖ САНАТОРИЯ (145, 178): зонты + шезлонги
        if (putW('beach_kit_sf', 165, 206, 4.2, 0.4)) n++
        if (putW('beach_umbrella_sf', 145 + 20, 178 + 14, 2.6, 1.1)) n++
        // 60.2 ВЗРЫВНЫЕ БОЧКИ — промзона Железногорска + промысел
        {
          const zh = host.world.towns.find(tw => tw.name === 'ЖЕЛЕЗНОГОРСК')
          if (zh) { if (putW('oil_barrel_sf', zh.x + 10, zh.z + 8, 1.15, 0)) n++; if (putW('oil_barrel_sf', zh.x + 11.2, zh.z + 8.4, 1.15, 1.2)) n++ }
          if (putW('oil_barrel_sf', 60 + 20, 360 + 14, 1.15, 2.4)) n++
        }
        // 55.1 ЩУКА — «ожившая» рыба: у пирса санатория, в воде
        // (мелководье, кружит у свай — видна с променада)
        if (putW('pike_sf', 145 + 30, 178 + 6, 0.85, 2.2)) n++
        // 56.1 КРАБ — на каменистом берегу у КАМЕНКИ (смотрит в море)
        if (putW('crab_sf', -640 + 12, 60 + 5, 0.55, 0.4)) n++
        // ============ v249.3 «ДОКАЧАННОЕ С SKETCHFAB» (39 моделей) ============
        // Ориентация моделей проверена по видам сверху в headless-
        // просмотрщике: длинная ось Z у гаражей / автобусной остановки /
        // элеватора / старого пирса, ось X у канатной станции / скамейки /
        // «Днепра»; «перед» +Z у АЗС, жилого дома и двери-анимации; двери
        // гаражей и открытая сторона остановки — +X.
        const rnd = mulberryRandom(2493)
        // высота, при которой ПОЛОВИНА габарита модели по X/Z = half
        const fitH = (key: string, half: number): number => {
          const b = buildWorldProp(key, 1)
          return b ? half / Math.max(b.size.x, b.size.z, 0.01) : 1
        }
        // точка сбоку от дороги A→B (t — доля пути, off — отступ от оси);
        // yaw разворачивает «перед» модели (+z) К дороге
        const roadside = (ax: number, az: number, bx: number, bz: number, t: number, off: number): [number, number, number] => {
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1
          const nx = -dz / L, nz = dx / L
          const s = off >= 0 ? -1 : 1
          return [ax + dx * t + nx * off, az + dz * t + nz * off, Math.atan2(s * nx, s * nz)]
        }
        // длинная ось Z — ВДОЛЬ дороги, открытая сторона (+X) — к дороге
        const alongRoad = (ax: number, az: number, bx: number, bz: number, t: number, off: number): [number, number, number] => {
          const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1
          const nx = -dz / L, nz = dx / L
          return [ax + dx * t + nx * off, az + dz * t + nz * off, Math.atan2(dx / L, dz / L) + (off > 0 ? 0 : Math.PI)]
        }
        // --- ЗДАНИЯ ---
        // 17.0 ГАРАЖИ — ГСК «КОНТУР» (-614, -110): два ряда воротами
        // (двери +X) друг к другу, между ними двор
        if (putW('garages_sf', -566, -110, 3.2, 0, { dry: true })) n++
        if (putW('garages_sf', -556, -110, 3.2, Math.PI, { dry: true })) n++
        // 18.0 АЗС (перед +Z) — трасса Центральный → Железногорск
        {
          // v249.3: площадка АЗС фиксированная — сухая и ровная (roadside давал (204,247): лёд озера, уклон 9.2 м)
          const yaw = roadside(0, 0, 350, 380, 0.62, 17)[2]
          if (putW('gasstation_sf', 176, 173, 5, yaw, { dry: true })) n++
        }
        // 19.0 ЖИЛОЙ ДОМ СТАРОГО ФОНДА (перед +Z) — окраины Железногорска и Каменки
        if (putW('residential_sf', 272, 396, 15, Math.atan2(100, -44), { dry: true })) n++
        if (putW('residential_sf', -556, 520, 15, Math.atan2(72, -42), { dry: true })) n++
        // 22.0 ПОДСТАНЦИЯ (дверь +Z) — у ГЭС «Заречье»
        if (putW('substation_sf', 18, 170, 0, 0.9, { dry: true })) n++
        // 21.0 ЗЕРНОВОЙ ЭЛЕВАТОР (длинная ось Z, реальный масштаб,
        // h=22 м → 75 м вдоль Z) — восточнее посёлка «Элеватор»
        if (putW('grain_elevator_sf', 466, -38, 22, 0, { dry: true })) n++
        // 23.0 МАГАЗИН «ПРОДУКТЫ» — интерьер GLB + наша оболочка
        // (дверь +z, вход свободен: прилавок у дальней стены) — Центральный
        if (putW('shop_sf', -64, 76, 0, 0, { dry: true, shell: true })) n++
        // 24.0 МЕТЕОСТАНЦИЯ — двор у вышки «МЕТЕО» (-265, -296)
        if (putW('meteo_sf', -264, -280, 1.9, 0.6, { dry: true, sink: 0.4 })) n++
        // 24.1 РАДИОТЕЛЕСКОП «MM WAVE SOLAR» (32.2, v249.4) — научный двор
        // «МЕТЕО»: 40 м от метеостанции, тарелка смотрит на юго-запад
        if (putW('radiotelescope_sf', -294, -208, 7, Math.PI * 0.75, { dry: true, sink: 0.6 })) n++
        // 25.0 СТАНЦИЯ КАНАТНОЙ ДОРОГИ (длинная ось X, платформа −X,
        // h=10 → 34 м) — у верхней станции подъёмника
        if (putW('ski_gondola_sf', -105 - 58, -385 - 4, 10, 0, { dry: true })) n++
        // 26.0 ПОЖАРНАЯ ВЫШКА (нога-цилиндр: под ней проходится) — у «ВЫСОТКИ»
        if (putW('fire_lookout_sf', 428, 450, 14, 0.4, { dry: true, sink: 0.6 })) n++
        // 27.0 КАРУСЕЛЬ «НОВОГОДНЯЯ» (анимация «Take 001») — парк «ЛУЧ»
        if (putW('carousel_sf', 118, 456, 0, 0.3, { dry: true, anim: true })) n++
        // 28.0 ДВЕРЬ БУНКЕРА (анимация «loop», перед +Z) — база «ЩИТ»
        if (putW('vault_door_sf', 14, -104, 0, 0, { dry: true, anim: true })) n++
        // --- ПРОМЗОНА / ФЕРМА / МЕБЕЛЬ ---
        // 30.0 ПРОМЗАВОДСКОЙ НАБОР (резервуары/ эстакады, ~45×35 м) —
        // восточная окраина Железногорска
        if (putW('industrial_sf', 416, 360, 6, 0.5, { dry: true })) n++
        // 31.0 ФЕРМА (амбар + постройки, фасад амбара +X) — за Заречьем
        if (putW('farm_set_sf', 50, 200, 8, 0, { dry: true })) n++
        // 29.0 СОВЕТСКАЯ МЕБЕЛЬ (плита-подставка снята) — свалка и гаражный двор
        if (putW('furniture_sf', -596, 83, 0, 0.4, { dry: true, slab: true })) n++
        if (putW('furniture_sf', -567, -124, 0, 2.2, { dry: true, slab: true })) n++
        // --- ГОРОДСКИЕ МЕЛОЧИ ---
        // 32.0 АВТОБУСНЫЕ ОСТАНОВКИ — у Железногорска, Лугового, Полдня
        // и на трассе «Аэродром — Порт»
        for (const r of [
          [0, 0, 350, 380, 0.86, 8], [0, 0, -180, -160, 0.8, -8],
          [-60, 430, 0, 0, 0.14, 8], [540, 100, 560, -80, 0.3, -8],
        ] as [number, number, number, number, number, number][]) {
          const [x, z, yaw] = alongRoad(r[0], r[1], r[2], r[3], r[4], r[5])
          if (putW('bus_stop_sf', x, z, 2.5, yaw, { dry: true })) n++
        }
        // 33.0 СКАМЕЙКИ — променад санатория, парк, маяк
        if (putW('bench_sf', 127, 208, 0, 0, { dry: true })) n++
        if (putW('bench_sf', 121, 214, 0, 0.3, { dry: true })) n++
        if (putW('bench_sf', 92, 500, 0, 0.2, { dry: true })) n++
        if (putW('bench_sf', -762, -104, 0, 1.2, { dry: true })) n++
        // 34.0 ТРАНСПОРТНЫЕ КОНУСЫ — блокпост на дороге к «ЩИТУ» и карьер
        for (const [cx, cz, yaw] of [[-8, -62, 0.2], [-5, -66, 0.9], [-2, -70, 1.7],
          [-448, -38, 0.5], [-444, -42, 1.3], [-440, -46, 2.2]] as [number, number, number][]) {
          if (putW('cones_sf', cx, cz, 0.8, yaw, { dry: true })) n++
        }
        // --- ТРАНСПОРТ ---
        // 35.0 «ДНЕПР» С ЛЮЛЬКОЙ (нос +X, реальный масштаб) — гаражный двор
        if (putW('dnepr_sf', -567, -103, 1.2, 0.9, { dry: true })) n++
        // 36.0 АН-2 (нос +Z, размах 18 м) — стоянка аэродрома «Берёза»
        if (putW('an2_sf', 596, -150, 0, 2.4, { dry: true })) n++
        // 37.0 СТАРЫЙ ПИРС + ЛОДКА + УДИЛКА — берег у рыбного места: идём
        // от места рыбака в сторону заброса до первой воды, пирс
        // наполовину на берегу (сваи уходят под воду), лодка — у свай
        let piers = 0
        for (const fs of FISHING_SPOTS) {
          if (piers >= 2) break
          if (fs.pier) continue
          const dx = Math.sin(fs.yaw), dz = Math.cos(fs.yaw)
          let wx = NaN, wz = 0, wy = 0
          for (let s = 2; s < 46; s++) {
            const px = fs.x + dx * s, pz = fs.z + dz * s
            const w = waterSurfaceAt(px, pz)
            if (w !== null) { wx = px; wz = pz; wy = w; break }
          }
          if (!isFinite(wx)) continue
          const yaw = Math.atan2(dx, dz)
          if (putW('old_pier_sf', wx + dx * 2.6, wz + dz * 2.6, 2.0, yaw, { y: wy - 0.9, sink: 0 })) {
            piers++
            n++
            putW('fisher_boat_sf', wx + dx * 5.5 - dz * 3.4, wz + dz * 5.5 + dx * 3.4, 2.4, yaw + 0.4, { y: wy - 0.5, sink: 0 })
            putW('fishing_rod_sf', wx - dx * 3.4 + dz * 1.5, wz - dz * 3.4 - dx * 1.5, 1.5, yaw + 0.6, { rx: -0.35 })
          }
        }
        // --- ЛЕТАЮЩИЕ: 2 чайки, параплан, дрон — кружат (update: sfFlyers);
        // face — поправка «носа» модели к касательной круга ---
        // (нос +Z у чайки/дрона: face 0 или π, у параплана крыло вдоль Z,
        // летит по X: face ±π/2)
        const flyer = (key: string, h: number, cx: number, cz: number, r: number, alt: number, w: number, face: number) => {
          const b = buildWorldProp(key, h)
          const g = meshY(cx, cz)
          if (!b || !isFinite(g)) return
          host.scene.add(b.group)
          host.sfFlyers.push({ obj: b.group, cx, cz, y: Math.max(g, waterSurfaceAt(cx, cz) ?? g) + alt, r, w, ph: rnd() * 6.28, face })
        }
        flyer('seagull_sf', 0.7, 540, 100, 30, 20, 0.42, 0)
        flyer('seagull_sf', 0.7, 145, 178, 24, 14, -0.5, Math.PI)
        flyer('paramotor_sf', 9, 560, -80, 95, 46, 0.22, -Math.PI / 2)
        flyer('drone_sf', 0, 225, 50, 15, 24, 0.9, 0)
        // --- ЖИВОТНЫЕ-ДЕКОР ---
        // 38.0 ВОРОН (сидит на подставке, голова +X) — свалка
        if (putW('raven_sf', -604, 100, 0.6, 2.2, { dry: true })) n++
        // 39.0 ЛИСА (стоячая, голова +X) — лесопилка
        if (putW('fox_standing_sf', -352, 96, 0.6, -0.8, { dry: true })) n++
        // --- СЕЗОННОЕ: зимний режим «ЗИМА» (v239) ---
        if (isWinter()) {
          // 7.1 НАРЯДНАЯ ЁЛКА (ствол-цилиндр, крона не блокирует) — площади
          for (const [tx, tz] of [[-16, 12], [-538, 468], [366, 362]] as [number, number][]) {
            if (putW('xmas_decorated_sf', tx, tz, 9, rnd() * 3, { dry: true })) n++
          }
          // 40.0 СНЕГОВИКИ — дворы
          for (const [sx, sz] of [[22, -18], [-502, 468], [332, 398], [54, 192]] as [number, number][]) {
            if (putW('snowman_sf', sx, sz, 2, rnd() * 6.28, { dry: true })) n++
          }
          // 41.0 НАЛЕДЬ-СОСУЛЬКИ (модель — «сталагмиты» льда от основания,
          // ставим на землю у стен домов с сосульками на карнизах)
          let ic = 0
          for (const e of ICICLE_HOMES) {
            if (ic >= 14) break
            const ex = (e.x1 + e.x2) / 2, ez = (e.z1 + e.z2) / 2
            if (waterSurfaceAt(ex, ez) !== null) continue
            if (putW('icicles_sf', ex, ez, 0.6, Math.atan2(e.x2 - e.x1, e.z2 - e.z1), { sink: 0 })) ic++
          }
          // 42.0 СУГРОБЫ (длинная ось вдоль дороги) — обочины трасс
          for (const r of [
            [0, 0, 350, 380, 0.3, 5.5], [0, 0, 350, 380, 0.5, -5.5], [0, 0, 350, 380, 0.72, 5.5],
            [0, 0, -180, -160, 0.35, -5.5], [0, 0, -180, -160, 0.6, 5.5],
            [-60, 430, 0, 0, 0.4, 5.5], [-60, 430, 0, 0, 0.7, -5.5],
          ] as [number, number, number, number, number, number][]) {
            const [x, z, yaw] = alongRoad(r[0], r[1], r[2], r[3], r[4], r[5])
            if (putW('snow_pile_sf', x, z, 0, yaw)) n++
          }
          // 43.0 ЗАСНЕЖЕННЫЕ ВАУЛЫ / КУСТЫ — по лесным точкам (каждая N-я)
          let rk = 0, sb = 0
          for (const sp of BUSH_SPOTS) {
            if (rk % 211 === 0 && rk <= 211 * 6 && waterSurfaceAt(sp.x + 4, sp.z - 3) === null) {
              if (putW('rock_snow_sf', sp.x + 4, sp.z - 3, 2 + rnd() * 1.4, rnd() * 3, { sink: 0.4 })) n++
            }
            if (sb % 97 === 0 && sb <= 97 * 14 && waterSurfaceAt(sp.x, sp.z) === null) {
              if (putW('snow_bush_sf', sp.x, sp.z, 2 + rnd() * 1.2, rnd() * 6.28, { sink: 0.2 })) n++
            }
            rk++
            sb++
          }
        } else {
          // 44.0 МУХОМОРЫ (не зимой) — под хвойными, каждая 57-я точка
          let am = 0, ai = 0
          for (const sp of NATURE_SPOTS) {
            if (am >= 12) break
            if (!sp.conifer || ai++ % 57 !== 0) continue
            if (putW('amanita_sf', sp.x + 2.4, sp.z + 1.6, 0.32, rnd() * 6.28, { dry: true })) { am++; n++ }
          }
        }
        // v249.1: регистрируем коробки-коллайдеры (сетка уже
        // построена — добавляем в живую сетку, как лифты v179)
  return sfList
}
