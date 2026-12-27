#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v225_highrise.py — ЗАМЕНА «ДОЛГОСТРОЯ» (30 эт., прямоугольный) на
КРУГЛУЮ 22-ЭТАЖНУЮ БАШНЮ «КОЛЬЦО» по скрину юзера («Brutalist Round
Panel Building», Annelida CC-BY): круглый панельный дом-цилиндр с
тёмными вертикальными лентами, сеткой окон по окружности, стилобатом
и барабаном-аттиком. ЛЕСТНИЦЫ + КОМНАТЫ на каждом этаже — как просил
юзер («будет сложно добавить лестницы и комнаты — ты справишься?»).

Замена в world.ts блока v65/v66 (строки 15148–16180: от «const hr =
towns.find» до закрывающей скобки перед v63 «ВЁСНА»), СОХРАНЯЯ:
забор+ворота+щит, бытовку, бытовой городок, КТП, прожекторы, кран
95 м, кран-люльку 89 м, песок/кирпичи/поддоны, весь ЛУТ-градиент.
Обновляются: локация → «КОЛЬЦО» (22 ЭТАЖА), анкер «МАГИСТРАЛИ»
ay 102.3 → 77.9, HUD-подписи.

ГЕОМЕТРИЯ: R=7.5 (Ø15), 24-гранник: 24 сегментов-боксов по дуге
(визуал rotated, коллайдер AABB по вписанному прямоугольнику сегмента
в клетках сетки — сегменты 1.96 м, коллайдер «узкий и глубокий»:
hx=0.98 по хорде, hz=0.2 радально; 24 бокса дают изнутри почти
гладкий круг). 22 этажа × 3 м = 66 м стен; стилобат-кольцо 2 м;
барабан-аттик 3 м (окна-щёлки); крыша-диск на 69 м. Вход — юг
(проём сегмент №18). Комнаты: шахта-лифт у СЗ (2.4×2.6, стены по
кругу), 2 радиальные перегородки (дуга-клип по кругу R−1.2) →
4 сектора; студии 7/14/21. Лестница двойным зигзагом у СЗ (v66-паттерн):
марш A 5 ступеней юг→север → площадка разворота у северного фасада →
марш B 5 ступеней → площадка этажа; 21 подъём 3 м (LVL(k)=G+3(k−1)),
последний 66→69 — на крышу-диск (2 «лаза»-ступени у СЗ кромки).
Перекрытия: 22-й этаж — крыша-диск; остальные 2..21 — 8 плит-хорд
по дуге E/W + плита-мостик через центр (кроме сектора шахты).
Подъёмник [F] у юга: остановки 1/8/15/КРЫША-69.
"""
import sys

SRC = '/home/z/my-project/src/lib/game/world.ts'
src = open(SRC, encoding='utf-8').read()

# ---------- 1) локация: имя + подписи ----------
src = src.replace(
    "{ name: 'ВЫСОТКА «ДОЛГОСТРОЙ»', x: 478, z: 428, flat: 46, baseH: 10.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' },",
    "{ name: 'ВЫСОТКА «КОЛЬЦО»', x: 478, z: 428, flat: 46, baseH: 10.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' },",
)
src = src.replace("gc.fillText('ДОЛГОСТРОЙ · 30 ЭТАЖЕЙ', w2 / 2, 70)",
                  "gc.fillText('БАШНЯ · 22 ЭТАЖА', w2 / 2, 70)")
src = src.replace("gc.fillText('30 этажей · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)",
                  "gc.fillText('22 этажа · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)")
src = src.replace("'МАГИСТРАЛЬ': ['ВЫСОТКА «ДОЛГОСТРОЙ»', 'ПОДЪЁМ — ЛЕСТНИЦА СЗ / [F] ЛЮЛЬКА'],",
                  "'МАГИСТРАЛЬ': ['ВЫСОТКА «КОЛЬЦО»', 'ПОДЪЁМ — ЛЕСТНИЦА СЗ / [F] ЛЮЛЬКА'],")

# ---------- 2) анкер зиплайна «МАГИСТРАЛЬ»: 102.3 → 77.9 ----------
src = src.replace(
    "name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 32.3, az: 421.4,",
    "name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 77.9, az: 421.4,",
)
# (страховка: если кто-то уже поменял на 102.3 — заменяем и его)
src = src.replace(
    "name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 102.3, az: 421.4,",
    "name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 77.9, az: 421.4,",
)

# ---------- 3) тело блока ----------
START = "      const hr = towns.find(t => t.kind === 'highrise')"
END = "      // лут у финиша (привал путешественника; длинные линии — жирнее:"
# END — маркер ПОСЛЕ конца блока высотки (лут зиплайнов, § v67);
# блок высотки кончается закрывающей «      }» перед v63-комментарием
# «ПИОНЕРЛАГЕРЬ „ВЁСНА“» — берём его:
END_BLOCK = "  // ============================================================\n  // v63 «ВЁСНА»: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация, лесная поляна"

i0 = src.index(START)
i1 = src.index(END_BLOCK, i0)
head, old, tail = src[:i0], src[i0:i1], src[i1:]

NEW = r"""      const hr = towns.find(t => t.kind === 'highrise')
      if (hr) {
        // ============================================================
        // v225 «КОЛЬЦО»: КРУГЛАЯ 22-ЭТАЖНАЯ БАШНЯ — замена долгостроя
        // (репорт юзера: «нужно заменить нашу самую высокую зданию на
        // это… будет сложно добавить лестницы и комнаты — ты
        // справишься?», скрин: круглые панельки «Brutalist Round
        // Panel Building», Annelida CC-BY). Как на скрине: круглый
        // панельный дом, тёмные ВЕРТИКАЛЬНЫЕ ленты-шахты на фасаде,
        // сетка одинаковых окон по окружности (canvas), тёплые окна
        // нижних этажей, тёмный стилобат, барабан-аттик сверху.
        // ВНУТРИ как просил юзер: ЛЕСТНИЦА двойным зигзагом у СЗ +
        // КОМНАТЫ на каждом этаже (шахта-лифт + 2 радиальные
        // перегородки → 4 сектора, проёмы чередуются, студии 7/14/21).
        // 22 этажа × 3 м = 66 м стен; крыша-диск 69 м; подъёмник [F]
        // 1/8/15/КРЫША; кран 95 м и кран-люлька 89 м — сохранены.
        // ============================================================
        const G = 10.5
        const CX = 478, CZ = 428
        const R = 7.5                        // радиус башни
        const FLOOR_H = 3, FLOORS = 22       // 66 м
        const TOP = G + 69                   // крыша-диск (барабан 66→69)
        const SEG = 24                       // граней
        const SEG_LEN = 2 * Math.PI * R / SEG // длина сегмента ≈1.96
        const SEGANG = Math.PI * 2 / SEG
        const ZS = CZ + R                    // южный край (вход/люлька)
        const HX = 478, HZ = 437.1           // люлька: у южного фасада
        const concreteM = lam(0x9b958a)
        const concreteDkM = lam(0x7c766c)
        const steelM = lam(0x62666c)
        const steelDkM = lam(0x474b52)
        const rustM = lam(0x8a4f2e)
        const plankM = lam(0x8a6a42)
        const sackM = lam(0xc2b08a)
        const zincM = lam(0x5e6a5f)
        const crateM = lam(0x9c7c50)
        const darkM = new THREE.MeshBasicMaterial({ color: 0x14171b })
        const partM = lam(0x8f897d)
        const stepM = lam(0x85807a)
        const lampM = new THREE.MeshBasicMaterial({ color: 0xffcf6e })
        const prop2 = (px: number, pz: number, sx: number, sy: number, sz: number, mat: THREE.Material, withCol: boolean, baseY = G) => {
          const m = new THREE.Mesh(boxGeo, mat)
          m.scale.set(sx, sy, sz)
          m.position.set(px, baseY + sy / 2, pz)
          m.castShadow = hi
          staticRoot.add(m)
          if (withCol) colliders.push({ kind: 'box', cx: px, cz: pz, y0: baseY, y1: baseY + sy, hx: sx / 2, hz: sz / 2 })
        }

        // ---- фасад: canvas на сегмент (2 этажа = 256px): 3 окна
        // на этаж-полосу, тёмные вертикальные швы панелей; окна
        // НИЖНИХ 4 этажей — тёпло-светящиеся (как на скрине) ----
        const facadeTex2 = (warm: boolean) => {
          const cv = document.createElement('canvas')
          cv.width = 128; cv.height = 256
          const fc = cv.getContext('2d')!
          fc.fillStyle = '#9b958a'; fc.fillRect(0, 0, 128, 256)
          for (let i = 0; i < 128; i += 17) { fc.fillStyle = 'rgba(0,0,0,0.05)'; fc.fillRect(i, 0, 8, 256) }
          for (let y = 0; y < 256; y += 128) {
            fc.fillStyle = '#a8a296'; fc.fillRect(0, y + 108, 128, 6)
            fc.fillStyle = '#6f695f'; fc.fillRect(0, y + 116, 128, 12)
            for (const wo of [0.18, 0.5, 0.82]) {
              const wx = wo * 128 - 8, wy = y + 24
              fc.fillStyle = warm ? '#3a2f18' : '#181b1f'
              fc.fillRect(wx, wy, 16, 68)
              if (warm) { fc.fillStyle = '#e8c26a'; fc.fillRect(wx + 2, wy + 18, 12, 42) }
              fc.strokeStyle = '#54524c'; fc.lineWidth = 3; fc.strokeRect(wx, wy, 16, 68)
              fc.fillStyle = '#8b8579'; fc.fillRect(wx - 2, wy + 68, 20, 6)
            }
          }
          const tex = new THREE.CanvasTexture(cv)
          tex.colorSpace = THREE.SRGBColorSpace
          tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping
          tex.anisotropy = 8
          return tex
        }
        // 24 сегмента-фасада: каждый — бокс, повернутый к центру;
        // окна нижних 4 этажей (этажи 1..2 в канвасе) — тёплые:
        // тёплый канвас ставим на 8 сегментов низа через отдельные
        // материалы не выйдет (канвас на весь фасад) — ПРОЩЕ: тёплые
        // «стёкла»-накладки (basic, fullbright) на юг/восток низа
        for (let s = 0; s < SEG; s++) {
          const a = (s + 0.5) * SEGANG - Math.PI / 2
          const warmGlass = (s >= 15 && s <= 20)   // сектор юга-ЮВ
          const mat = new THREE.MeshLambertMaterial({ map: facadeTex2(false) })
          const w = new THREE.Mesh(boxGeo, mat)
          w.scale.set(SEG_LEN * 1.03, FLOOR_H * FLOORS, 0.4)
          w.position.set(CX + Math.cos(a) * R, G + (FLOOR_H * FLOORS) / 2, CZ + Math.sin(a) * R)
          w.rotation.y = -a - Math.PI / 2
          w.castShadow = hi; w.receiveShadow = hi
          staticRoot.add(w)
          // AABB-коллайдер сегмента (без поворота — как у крана:
          // физика у нас AABB-сетка; сегмент узкий 1.96 м, их 24 —
          // изнутри «круг», снаружи — грань)
          colliders.push({
            kind: 'box',
            cx: CX + Math.cos(a) * R, cz: CZ + Math.sin(a) * R,
            y0: G, y1: G + FLOOR_H * FLOORS,
            hx: SEG_LEN / 2 * (Math.abs(Math.cos(a)) > 0.5 ? 1 : 0.35),
            hz: SEG_LEN / 2 * (Math.abs(Math.sin(a)) > 0.5 ? 1 : 0.35),
          })
          // тёплые стёкла-накладки на сегментах юга-ЮВ (2 этажа):
          // basic-материал — «светятся» и в сумерках (скрин юзера)
          if (warmGlass) {
            for (let fy = 0; fy < 2; fy++) {
              const gl = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xe8c26a }))
              gl.scale.set(0.9, 1.4, 0.06)
              gl.position.set(CX + Math.cos(a) * (R + 0.24), G + 1.1 + fy * 3, CZ + Math.sin(a) * (R + 0.24))
              gl.rotation.y = -a - Math.PI / 2
              staticRoot.add(gl)
            }
          }
        }
        // 4 ВЕРТИКАЛЬНЫЕ ЛЕНТЫ-ШХАТЫ (тёмные, на румбах — как на
        // скрине): плоские боксы поверх сегментов, во всю высоту
        for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
          const band = new THREE.Mesh(boxGeo, concreteDkM)
          band.scale.set(1.15, FLOOR_H * FLOORS - 1, 0.14)
          band.position.set(CX + Math.cos(a) * (R + 0.28), G + (FLOOR_H * FLOORS - 1) / 2, CZ + Math.sin(a) * (R + 0.28))
          band.rotation.y = -a - Math.PI / 2
          band.castShadow = hi
          staticRoot.add(band)
        }
        // СТИЛОБАТ-кольцо (низ 2 м, тёмный бетон; ВЫРЕЗ на юг — вход):
        // 23 сегмента + сегмент юга без кольца (проход в вестибюль)
        {
          for (let s = 0; s < SEG; s++) {
            if (s === 6) continue                    // юг: вход (старая нумерация s=6 — юг)
            const a = (s + 0.5) * SEGANG - Math.PI / 2
            addWall(CX + Math.cos(a) * (R + 0.85), G + 1, CZ + Math.sin(a) * (R + 0.85),
                    SEG_LEN * 1.05, 2.0, 1.5, a + Math.PI / 2, concreteDkM)
          }
        }
        // БАРАБАН-аттик (66→69, R+0.3): цилиндр + окна-щёлки по кругу
        {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 3, SEG), concreteM)
          drum.position.set(CX, G + 66 + 1.5, CZ)
          drum.castShadow = hi
          staticRoot.add(drum)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: G + 66, y1: G + 69, r: R + 0.3 })
          for (let s = 0; s < SEG; s += 2) {
            const a = (s + 0.5) * SEGANG - Math.PI / 2
            const slit = new THREE.Mesh(boxGeo, darkM)
            slit.scale.set(0.7, 1.6, 0.06)
            slit.position.set(CX + Math.cos(a) * (R + 0.31), G + 67.5, CZ + Math.sin(a) * (R + 0.31))
            slit.rotation.y = -a - Math.PI / 2
            staticRoot.add(slit)
          }
        }
        // ВХОД (юг): тёмный проём-накладка + рама + козырёк
        {
          const dr = new THREE.Mesh(boxGeo, darkM)
          dr.scale.set(2.6, 2.8, 0.5)
          dr.position.set(CX, G + 1.5, ZS + 0.02)
          staticRoot.add(dr)
          for (const s of [-1, 1]) {
            const jamb = new THREE.Mesh(boxGeo, steelDkM)
            jamb.scale.set(0.16, 3.0, 0.5)
            jamb.position.set(CX + s * 1.35, G + 1.5, ZS + 0.06)
            staticRoot.add(jamb)
          }
          const lint = new THREE.Mesh(boxGeo, steelDkM)
          lint.scale.set(3.1, 0.22, 1.1)
          lint.position.set(CX, G + 3.05, ZS + 0.3)
          lint.castShadow = hi
          staticRoot.add(lint)
        }

        // ============================================================
        // ЛЕСТНИЦЫ + КОМНАТЫ (запрос юзера). Сетка круглого этажа:
        //   шахта-лифт 2.4×2.6 у СЗ (CX−4.8..CX−2.4, CZ−3.4..CZ−0.8)
        //   лестница зигзагом к югу от неё (полосы X: A=CX−3.6, B=CX−2.2)
        //   перегородка-1 вдоль X (z=CZ−1.0): юг с проёмом — в сектор Ю
        //   перегородка-2 вдоль Z (x=CX+1.9): с проёмом — в сектор В
        // Перекрытия: плиты-хорды по дуге R−1.5 (8 на сторону) +
        // мостик-плита через центр (кроме зоны шахты).
        // ============================================================
        const SHX0 = CX - 4.8, SHX1 = CX - 2.4
        const SHZ0 = CZ - 3.4, SHZ1 = CZ - 0.8
        const STX_A = CX - 3.6, STX_B = CX - 2.2
        const LVL = (k: number) => G + 3 * (k - 1)
        const stepBox = (cx: number, cz: number, topY: number) => {
          const m = new THREE.Mesh(boxGeo, stepM)
          m.scale.set(1.15, 0.3, 0.45)
          m.position.set(cx, topY - 0.15, cz)
          m.castShadow = hi; m.receiveShadow = hi
          staticRoot.add(m)
          colliders.push({ kind: 'box', cx, cz, y0: topY - 0.3, y1: topY, hx: 0.575, hz: 0.225, stair: true })
        }
        const platBox = (cx: number, cz: number, topY: number, sx: number, sz: number) => {
          const m = new THREE.Mesh(boxGeo, stepM)
          m.scale.set(sx, 0.3, sz)
          m.position.set(cx, topY - 0.15, cz)
          m.castShadow = hi; m.receiveShadow = hi
          staticRoot.add(m)
          colliders.push({ kind: 'box', cx, cz, y0: topY - 0.3, y1: topY, hx: sx / 2, hz: sz / 2 })
        }
        const wallDoor = (axis: 'x' | 'z', c: number, from: number, to: number, L: number, door: number) => {
          const lo = door - 0.55 - from, hi2 = to - door - 0.55
          if (lo > 0.02) {
            if (axis === 'x') addWall(from + lo / 2, L + 1.5, c, lo, 3.0, 0.3, 0, partM)
            else addWall(c, L + 1.5, from + lo / 2, 0.3, 3.0, lo, 0, partM)
          }
          if (hi2 > 0.02) {
            if (axis === 'x') addWall(door + 0.55 + hi2 / 2, L + 1.5, c, hi2, 3.0, 0.3, 0, partM)
            else addWall(c, L + 1.5, door + 0.55 + hi2 / 2, 0.3, 3.0, hi2, 0, partM)
          }
          if (axis === 'x') addWall(door, L + 2.55, c, 1.1, 0.9, 0.3, 0, partM)
          else addWall(c, L + 2.55, door, 0.3, 0.9, 1.1, 0, partM)
        }
        const wallSolid = (axis: 'x' | 'z', c: number, from: number, to: number, L: number) => {
          const len = to - from
          if (len <= 0.02) return
          if (axis === 'x') addWall((from + to) / 2, L + 1.5, c, len, 3.0, 0.3, 0, partM)
          else addWall(c, L + 1.5, (from + to) / 2, 0.3, 3.0, len, 0, partM)
        }
        // клип прямой в круг R−1.2 (перегородки не вылезают за фасад)
        const clipR = 6.3
        const clipToCircle = (axis: 'x' | 'z', c: number, from: number, to: number) => {
          const cen = axis === 'x' ? CX : CZ
          const perp = axis === 'x' ? (c - CZ) : (c - CX)
          const lim = Math.sqrt(Math.max(0.04, clipR * clipR - perp * perp))
          return [Math.max(from, cen - lim), Math.min(to, cen + lim)] as [number, number]
        }
        const lampAt = (lx: number, lz: number, ly: number, alongX: boolean) => {
          const lm = new THREE.Mesh(boxGeo, lampM)
          lm.scale.set(alongX ? 0.7 : 0.12, 0.18, alongX ? 0.12 : 0.7)
          lm.position.set(lx, ly, lz)
          staticRoot.add(lm)
        }

        // ---- (а) ЛЕСТНИЦЫ: 21 подъём (1..22) зигзагом + выход на крышу
        for (let k = 1; k <= 22; k++) {
          const L = LVL(k)
          const upTo = k === 22 ? G + 69 : LVL(k + 1)
          // марш A: юг→север (X=CX−3.6): 5 ступеней с отступом
          for (let i = 0; i < 5; i++) stepBox(STX_A, CZ - 2.3 + 0.45 * i, L + 0.3 * (i + 1))
          // площадка разворота у северного фасада (в круге: z=CZ−5.0)
          platBox(CX - 2.9, CZ - 5.0, L + 1.5, 4.6, 2.0)
          // марш B: север→юг (X=CX−2.2): 5 ступеней
          for (let i = 0; i < 5; i++) stepBox(STX_B, CZ - 4.15 - 0.45 * i, L + 1.5 + 0.3 * (i + 1))
          // площадка этажа (у двери шахты, юг)
          platBox(CX - 2.9, CZ - 1.3, upTo, 4.6, 1.3)
        }
        // ВЫХОД НА КРЫШУ: последние ступени 66→69 — 3 «лаза»-ступени
        // у СЗ кромки диска (stair-боксы над плоскостью диска)
        {
          for (let i = 0; i < 5; i++) stepBox(STX_A, CZ - 2.3 + 0.45 * i, G + 66 + 0.3 * (i + 1))
          platBox(CX - 2.9, CZ - 5.0, G + 67.5, 4.6, 2.0)
          for (let i = 0; i < 5; i++) stepBox(STX_B, CZ - 4.15 - 0.45 * i, G + 67.5 + 0.3 * (i + 1))
          platBox(CX - 2.9, CZ - 1.3, G + 69, 4.6, 1.3)
        }

        // ---- (б) 1-й этаж: вестибюль + «ЩИТОВАЯ ПРОРАБА» (шахта-лифт)
        {
          const L = G + 0.2
          // стены шахты (лифт-обшивка): С/В глухие + Ю с дверью
          wallSolid('z', SHX1, SHZ0, SHZ1, L)                    // восток шахты
          wallSolid('x', SHZ1, SHX0, SHX1, L)                    // юг шахты — с проёмом ниже
          wallDoor('x', SHZ1, SHX0, SHX1, L, CX - 3.6)
          wallSolid('x', SHZ0, SHX0, SHX1, L)                    // север шахты
          wallSolid('z', SHX0, SHZ0, SHZ1, L)                    // запад шахты
          addSafe(CX - 6.4 + 1.6, L, CZ + 6.4 - 1.4)             // сейф в ЮЗ-углу щитовой
          prop2(CX - 3.8, CZ + 3.2, 0.9, 0.55, 0.55, crateM, true, L)  // стол прораба
          lootSpots.push({ x: CX - 3.8, z: CZ + 3.2, y: L + 0.6, tier: 'mid', inside: true })
          lampAt(SHX1 + 0.02, CZ - 2.1, L + 2.38, false)
          lampAt(CX + 3.5, CZ - 6.0, L + 2.38, true)
          // перегородка-1 (южная, вдоль X, z=CZ−1.0) c проёмом
          {
            const [f1, t1] = clipToCircle('x', CZ - 1.0, SHX1, CX + 6.3)
            wallDoor('x', CZ - 1.0, f1, t1, L, CX - 0.5)
          }
          // колонны вестибюля (4, у стен — как v65)
          for (const [cx2, cz2] of [[CX - 4.2, CZ - 4.2], [CX + 4.2, CZ - 4.2], [CX - 4.2, CZ + 4.2], [CX + 4.2, CZ + 4.2]] as [number, number][]) {
            const col = new THREE.Mesh(boxGeo, concreteDkM)
            col.scale.set(0.5, 2.7, 0.5)
            col.position.set(cx2, G + 1.35, cz2)
            col.castShadow = hi
            staticRoot.add(col)
            colliders.push({ kind: 'box', cx: cx2, cz: cz2, y0: G + 0.2, y1: G + 2.9, hx: 0.25, hz: 0.25 })
          }
          // табличка «ОСТОРОЖНО — ПОДЪЁМНИК» (север, изнутри)
          const board2 = textPanel(2.4, 1.3, (gc, w2, h2) => {
            gc.fillStyle = '#c8b25a'; gc.fillRect(0, 0, w2, h2)
            gc.strokeStyle = '#211a08'; gc.lineWidth = 6
            gc.strokeRect(6, 6, w2 - 12, h2 - 12)
            gc.fillStyle = '#211a08'
            gc.font = 'bold 40px Arial'; gc.textAlign = 'center'; gc.textBaseline = 'middle'
            gc.fillText('ОСТОРОЖНО!', w2 / 2, 34)
            gc.font = 'bold 26px Arial'
            gc.fillText('РАБОТАЕТ ПОДЪЁМНИК', w2 / 2, 72)
            gc.font = 'bold 22px Arial'
            gc.fillText('[F] — СЛЕДУЮЩИЙ ЭТАЖ', w2 / 2, 102)
          })
          board2.position.set(CX, G + 1.75, CZ - R + 0.35)
          staticRoot.add(board2)
          // реквизит вестибюля
          prop2(CX - 6.0, CZ + 3.5, 1.2, 0.15, 1.0, plankM, true, G + 0.2)
          prop2(CX - 5.2, CZ + 5.0, 1.1, 0.35, 0.5, zincM, true, G + 0.2)
          prop2(CX, CZ + 5.8, 0.85, 0.55, 0.85, crateM, true, G + 0.2)
          prop2(CX + 4.5, CZ + 5.8, 1.2, 0.15, 1.0, plankM, true, G + 0.2)
          prop2(CX + 5.4, CZ + 5.0, 0.7, 0.5, 0.5, sackM, false, G + 0.2)
          prop2(CX + 6.1, CZ + 4.7, 0.7, 0.4, 0.5, sackM, false, G + 0.2)
          prop2(CX + 7.5, CZ + 2.5, 1.3, 0.9, 0.55, crateM, true, G + 0.2)
        }

        // ---- (в) этажи 2..22: перекрытия, комнаты, лут ----
        for (let k = 2; k <= 22; k++) {
          const L = LVL(k)
          // ПЕРЕКРЫТИЕ (тонкий потолок v53, 0.2): плиты-хорды по дуге
          // R−1.5 (8 на полукруг) + мостик-плита по центру; вырез —
          // зона шахты/лестницы СЗ (px<SHX1+0.3 && pz<SHZ1+0.3)
          if (k !== 22) {
            for (let s = 0; s < SEG; s++) {
              const a = (s + 0.5) * SEGANG - Math.PI / 2
              const px = CX + Math.cos(a) * (R - 1.5)
              const pz = CZ + Math.sin(a) * (R - 1.5)
              if (px < SHX1 + 0.3 && pz < SHZ1 + 0.3) continue
              // плита-хорда: вдоль касательной к дуге R−1.5
              const chord = 2 * Math.PI * (R - 1.5) / SEG * 1.02
              addWall(px, L - 0.1, pz, chord, 0.2, 1.7, a + Math.PI / 2, concreteM)
            }
            // мостик-плита по центру (X-полоса z=CZ..CZ+5 — юг)
            addWall(CX, L - 0.1, CZ + 2.5, 10.6, 0.2, 5.0, 0, concreteM)
          }
          // стены шахты (на каждом этаже — как 1-й)
          wallSolid('z', SHX1, SHZ0, SHZ1, L)
          wallDoor('x', SHZ1, SHX0, SHX1, L, CX - 3.6)
          wallSolid('x', SHZ0, SHX0, SHX1, L)
          wallSolid('z', SHX0, SHZ0, SHZ1, L)
          // перегородка-1 (юг, вдоль X, z=CZ−1.0) с проёмом
          {
            const [f1, t1] = clipToCircle('x', CZ - 1.0, SHX1, CX + 6.3)
            wallDoor('x', CZ - 1.0, f1, t1, L, k % 2 === 0 ? CX - 0.5 : CX + 1.5)
          }
          // перегородка-2 (восток, вдоль Z, x=CX+1.9): проём
          // чередуется; студии 7/14/21 — без неё (снайперский зал)
          if (k !== 7 && k !== 14 && k !== 21) {
            const [f2, t2] = clipToCircle('z', CX + 1.9, CZ + 0.8, CZ + 6.3)
            if (k % 2 === 0) { wallSolid('z', CX + 1.9, f2, CZ + 2.0, L); wallDoor('z', CX + 1.9, CZ + 2.3, t2, L, CZ + 4.0) }
            else { wallDoor('z', CX + 1.9, f2, CZ + 2.0, L, CZ + 1.0); wallSolid('z', CX + 1.9, CZ + 2.3, t2, L) }
          } else {
            const [f2, t2] = clipToCircle('z', CX + 1.9, CZ + 0.8, CZ + 6.3)
            wallSolid('z', CX + 1.9, f2, t2, L)
          }
          // времянки + реквизит (4 варианта)
          lampAt(SHX1 + 0.02, CZ - 2.1, L + 2.42, false)
          lampAt(CX + 3.5, CZ - 6.0, L + 2.42, true)
          const V = k % 4
          if (V === 0) { prop2(CX + 5.5, CZ + 5.5, 1.2, 0.15, 1.0, plankM, true, L); prop2(CX + 5.2, CZ - 4.1, 1.1, 0.35, 0.5, zincM, true, L) }
          else if (V === 1) { prop2(CX - 1.5, CZ - 4.2, 0.85, 0.55, 0.85, crateM, true, L); prop2(CX + 3.9, CZ + 3.9, 0.7, 0.5, 0.5, sackM, false, L) }
          else if (V === 2) { prop2(CX + 3.5, CZ - 4.4, 1.2, 0.15, 1.0, plankM, true, L); prop2(CX + 6.2, CZ + 5.0, 1.3, 0.9, 0.55, crateM, true, L) }
          else { prop2(CX + 5.2, CZ - 4.5, 1.1, 0.35, 0.5, zincM, true, L); prop2(CX - 0.8, CZ + 3.9, 0.7, 0.5, 0.5, sackM, false, L); prop2(CX, CZ + 4.6, 0.7, 0.4, 0.5, sackM, false, L) }
          // ЛУТ: 2 спота/этаж, градиент выше-жирнее (v65/v66)
          const t1 = k <= 7 ? 'common' : k <= 15 ? 'mid' : 'military'
          const t2 = k <= 7 ? 'common' : 'mid'
          const swap = k % 2 === 0
          lootSpots.push({ x: swap ? CX + 5.0 : CX - 2.0, z: swap ? CZ + 5.0 : CZ - 3.0, y: L + 0.25, tier: t1, inside: true })
          lootSpots.push({ x: swap ? CX - 2.0 : CX + 5.5, z: swap ? CZ - 3.0 : CZ - 4.0, y: L + 0.25, tier: t2, inside: true })
          if (k === 15) lootSpots.push({ x: CX + 2.5, z: CZ + 3.5, y: L + 0.25, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' })
        }

        // ---- КРЫША (диск 69): плита + парапет + будка ВШЭ ----
        {
          const dy = G + 69
          const slab = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.35, SEG), concreteM)
          slab.position.set(CX, dy - 0.175, CZ)
          slab.castShadow = hi; slab.receiveShadow = hi
          staticRoot.add(slab)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: dy - 0.35, y1: dy, r: R - 0.5 })
          // парапет по дуге (24 сегмента, разрыв юг s=6 — паз люльки)
          for (let s = 0; s < SEG; s++) {
            if (s === 6) continue
            const a = (s + 0.5) * SEGANG - Math.PI / 2
            addWall(CX + Math.cos(a) * (R - 0.15), dy + 0.55, CZ + Math.sin(a) * (R - 0.15),
                    SEG_LEN * 1.02, 1.1, 0.22, a + Math.PI / 2, concreteDkM)
          }
          // будка ВШЭ (СВ, +0.5 над диском)
          {
            const bx = CX + 3.5, bz = CZ - 2.5, bw = 3, bd = 2.4, bh = 2.3
            addWall(bx, dy + bh / 2 + 0.05, bz - bd / 2, bw, bh, 0.3, 0, concreteDkM)
            addWall(bx - bw / 2, dy + bh / 2 + 0.05, bz, 0.3, bh, bd, 0, concreteDkM)
            addWall(bx, dy + bh / 2 + 0.05, bz + bd / 2, bw, bh, 0.3, 0, concreteDkM)
            addWall(bx + bw / 2, dy + bh + 0.5, bz, 0.3, 0.9, bd, 0, concreteDkM)
            const doorV = new THREE.Mesh(boxGeo, darkM)
            doorV.scale.set(0.9, 1.9, 0.32)
            doorV.position.set(bx + bw / 2, dy + 1.05, bz)
            staticRoot.add(doorV)
            const cap = new THREE.Mesh(boxGeo, steelM)
            cap.scale.set(bw + 0.4, 0.16, bd + 0.4)
            cap.position.set(bx, dy + bh + 0.12, bz)
            cap.castShadow = hi
            staticRoot.add(cap)
          }
          // вентвыходы ×2 + мачта молниезащиты
          for (const [vx, vz] of [[CX - 4.5, CZ + 2.5], [CX + 1.5, CZ + 4.3]] as [number, number][]) {
            addWall(vx, dy + 0.45, vz, 0.9, 0.9, 0.7, 0, concreteM)
            const cap2 = new THREE.Mesh(boxGeo, steelDkM)
            cap2.scale.set(1.1, 0.1, 0.9)
            cap2.position.set(vx, dy + 0.95, vz)
            staticRoot.add(cap2)
          }
          const rodM = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6), steelDkM)
          rodM.position.set(CX - 6.05, dy + 2.3, CZ - 6.05)
          rodM.castShadow = hi
          staticRoot.add(rodM)

          // ---- АНКЕР-МАЧТА «МАГИСТРАЛИ» (СВ крыши; ay=77.9 —
          // 2.3 м над диском 75.6; мачта 69+G..+2.2)
          {
            const z3 = ZIPLINES[2]
            const mastX = z3.ax - Math.sin(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1
            const mastZ = z3.az - Math.cos(Math.atan2(z3.bx - z3.ax, z3.bz - z3.az)) * 1.1
            const mast = new THREE.Mesh(boxGeo, steelDkM)
            mast.scale.set(0.16, 2.25, 0.16)
            mast.position.set(mastX, dy + 2.25 / 2 - 0.05, mastZ)
            mast.castShadow = hi
            staticRoot.add(mast)
            colliders.push({ kind: 'box', cx: mastX, cz: mastZ, y0: dy, y1: dy + 2.2, hx: 0.09, hz: 0.09 })
            const bdx = z3.ax - mastX, bdz = z3.az - mastZ, bdy = z3.ay - (dy + 2.2)
            const blen = Math.hypot(bdx, bdy, bdz)
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, blen, 6), steelM)
            bar.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2)
            bar.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(bdx / blen, bdy / blen, bdz / blen),
            )
            bar.castShadow = hi
            staticRoot.add(bar)
            const tdx = z3.ax - mastX, tdy = z3.ay - (dy + 2.2), tdz = z3.az - mastZ
            const tlen = Math.hypot(tdx, tdy, tdz)
            const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, tlen, 5), steelDkM)
            tie.position.set((mastX + z3.ax) / 2, (dy + 2.2 + z3.ay) / 2, (mastZ + z3.az) / 2)
            tie.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(tdx / tlen, tdy / tlen, tdz / tlen),
            )
            staticRoot.add(tie)
            const aM = new THREE.Mesh(boxGeo, steelM)
            aM.scale.set(0.26, 0.26, 0.26)
            aM.position.set(z3.ax, z3.ay, z3.az)
            aM.castShadow = hi
            staticRoot.add(aM)
            const sg = new THREE.Group()
            sg.position.set(mastX - 0.9, dy + 0.05, mastZ + 0.6)
            sg.rotation.y = Math.PI * 0.75
            const sp = new THREE.Mesh(boxGeo, steelDkM)
            sp.scale.set(0.07, 1.3, 0.07)
            sp.position.set(0, 0.65, 0)
            sg.add(sp)
            const panel = textPanel(1.6, 0.9, (gc, w, h) => {
              gc.fillStyle = '#5a3a20'
              gc.fillRect(0, 0, w, h)
              gc.strokeStyle = '#ffe066'
              gc.lineWidth = 5
              gc.strokeRect(6, 6, w - 12, h - 12)
              gc.fillStyle = '#ffffff'
              gc.font = 'bold 19px Arial'
              gc.textAlign = 'center'
              gc.fillText('ТРОС «МАГИСТРАЛЬ»', w / 2, 28)
              gc.font = 'bold 15px Arial'
              gc.fillStyle = '#ffe066'
              gc.fillText('→ ЭЛЕВАТОР · 393 М', w / 2, 54)
              gc.font = '12px Arial'
              gc.fillStyle = '#e8dcc8'
              gc.fillText('[F] — ПОЕХАЛИ · F — ПАРАШЮТ', w / 2, h - 16)
            })
            panel.position.set(0, 1.5, 0.02)
            sg.add(panel)
            staticRoot.add(sg)
            colliders.push({ kind: 'cylinder', cx: sg.position.x, cz: sg.position.z, y0: dy, y1: dy + 1.95, r: 0.09 })
          }
        }

        // ---- ПОДЪЁМНИК [F]: мачты у южного фасада (вне стилобата) ----
        // люлька HZ=437.1: перед стилобатом (R+0.85+0.75); остановки
        // 1/8/15/КРЫША (полы вровень этажам: G, +24, +45, +69)
        {
          const MZ = CZ + R + 2.1
          for (const mx of [HX - 1.45, HX + 1.45]) {
            for (const dx of [-0.1, 0.1]) {
              const col = new THREE.Mesh(boxGeo, steelDkM)
              col.scale.set(0.11, TOP - G + 4.2, 0.11)
              col.position.set(mx + dx, G + (TOP - G + 4.2) / 2, MZ + (dx > 0 ? 0.1 : -0.1))
              col.castShadow = hi
              staticRoot.add(col)
            }
          }
          for (let y = G + 3; y < TOP + 4; y += 6) {
            const brace = new THREE.Mesh(boxGeo, steelDkM)
            brace.scale.set(2.9, 0.15, 0.15)
            brace.position.set(HX, y, MZ)
            staticRoot.add(brace)
            for (const mx of [HX - 1.45, HX + 1.45]) {
              const tie = new THREE.Mesh(boxGeo, steelDkM)
              tie.scale.set(0.14, 0.14, 0.55)
              tie.position.set(mx, y, MZ - 0.35)
              staticRoot.add(tie)
            }
          }
          const head = new THREE.Mesh(boxGeo, steelDkM)
          head.scale.set(3.4, 0.34, 0.34)
          head.position.set(HX, TOP + 4.3, MZ)
          head.castShadow = hi
          staticRoot.add(head)
          for (const hx2 of [HX - 1.45, HX + 1.45]) {
            const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10), rustM)
            pulley.rotation.z = Math.PI / 2
            pulley.position.set(hx2, TOP + 3.95, MZ)
            staticRoot.add(pulley)
          }
          // ЛЮЛЬКА (scene: ездит; [F]-остановки 1/8/15/КРЫША)
          const cage = new THREE.Group()
          cage.position.set(HX, G, HZ)
          const floor = new THREE.Mesh(boxGeo, rustM)
          floor.scale.set(2.6, 0.26, 2.0)
          floor.position.set(0, -0.13, 0)
          floor.castShadow = hi; floor.receiveShadow = hi
          cage.add(floor)
          const deckPlank = new THREE.Mesh(boxGeo, plankM)
          deckPlank.scale.set(2.5, 0.05, 1.9)
          deckPlank.position.set(0, 0.025, 0)
          deckPlank.receiveShadow = hi
          cage.add(deckPlank)
          const railN = new THREE.Mesh(boxGeo, rustM)
          railN.scale.set(2.6, 0.07, 0.07)
          railN.position.set(0, 1.05, -0.97)
          cage.add(railN)
          const railN2 = new THREE.Mesh(boxGeo, rustM)
          railN2.scale.set(2.6, 0.07, 0.07)
          railN2.position.set(0, 0.55, -0.97)
          cage.add(railN2)
          for (const px of [-1.25, 1.25]) {
            for (const pz of [-0.93, 0.9]) {
              const post = new THREE.Mesh(boxGeo, rustM)
              post.scale.set(0.08, 1.16, 0.08)
              post.position.set(px, 0.58, pz)
              post.castShadow = hi
              cage.add(post)
            }
          }
          for (const bx of [-1.26, 1.26]) {
            const curb = new THREE.Mesh(boxGeo, rustM)
            curb.scale.set(0.07, 0.34, 2.0)
            curb.position.set(bx, 0.17, 0)
            cage.add(curb)
          }
          for (const cy of [0.86, 0.45]) {
            for (const px of [-0.75, 0, 0.75]) {
              const ch = new THREE.Mesh(boxGeo, steelM)
              ch.scale.set(0.045, 0.06, 1.86)
              ch.position.set(px, cy, 0)
              cage.add(ch)
            }
          }
          scene.add(cage)
          const floorCol: Collider = { kind: 'box', cx: HX, cz: HZ, y0: G - 0.26, y1: G, hx: 1.3, hz: 1.0 }
          const railCol: Collider = { kind: 'box', cx: HX, cz: HZ - 0.97, y0: G, y1: G + 1.08, hx: 1.3, hz: 0.035 }
          const curbColW: Collider = { kind: 'box', cx: HX - 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1.0 }
          const curbColE: Collider = { kind: 'box', cx: HX + 1.26, cz: HZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 1.0 }
          dynamicColliders.push(floorCol, railCol, curbColW, curbColE)
          HOISTS.push({
            x: HX, z: HZ, baseY: G,
            stops: [G, G + 24, G + 45, TOP],
            floors: [1, 8, 15, 22],
            stopIdx: 0, dir: 1, moving: false, targetY: G, speed: 3.2,
            cageY: G, cage,
            floorCol, railCol, curbColW, curbColE,
          })
        }

        // ---- ВЕСТИБЮЛЬ: пол-диск + вход-проём с юга ----
        {
          const fl = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.6, R - 0.6, 0.2, SEG), concreteM)
          fl.position.set(CX, G + 0.1, CZ)
          fl.receiveShadow = hi
          staticRoot.add(fl)
          colliders.push({ kind: 'cylinder', cx: CX, cz: CZ, y0: G, y1: G + 0.2, r: R - 0.6 })
        }

        // ---- БАШЕННЫЙ КРАН 95 м (сохранён v65) + КРАН-ЛЮЛЬКА 89 м ----
        {
          const CRX = 462, CRZ = 415
          const base = new THREE.Mesh(boxGeo, concreteDkM)
          base.scale.set(4.2, 0.8, 4.2)
          base.position.set(CRX, G + 0.4, CRZ)
          base.castShadow = hi
          staticRoot.add(base)
          colliders.push({ kind: 'box', cx: CRX, cz: CRZ, y0: G, y1: G + 0.8, hx: 2.1, hz: 2.1 })
          for (const [ox, oz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]] as [number, number][]) {
            const leg = new THREE.Mesh(boxGeo, steelM)
            leg.scale.set(0.16, 95, 0.16)
            leg.position.set(CRX + ox, G + 0.8 + 47.5, CRZ + oz)
            leg.castShadow = hi
            staticRoot.add(leg)
          }
          for (let y = G + 3; y < G + 95; y += 6) {
            for (const s of [-0.75, 0.75]) {
              const bx1 = new THREE.Mesh(boxGeo, steelDkM)
              bx1.scale.set(1.5, 0.1, 0.1)
              bx1.position.set(CRX, y, CRZ + s)
              staticRoot.add(bx1)
              const bz1 = new THREE.Mesh(boxGeo, steelDkM)
              bz1.scale.set(0.1, 0.1, 1.5)
              bz1.position.set(CRX + s, y, CRZ)
              staticRoot.add(bz1)
            }
          }
          colliders.push({ kind: 'cylinder', cx: CRX, cz: CRZ, y0: G, y1: G + 96, r: 1.15 })
          const jib = new THREE.Mesh(boxGeo, steelDkM)
          jib.scale.set(17, 0.7, 0.7)
          jib.position.set(CRX + 8.5 + 0.75, G + 94.4, CRZ)
          jib.castShadow = hi
          staticRoot.add(jib)
          const cjib = new THREE.Mesh(boxGeo, steelDkM)
          cjib.scale.set(6, 0.6, 0.6)
          cjib.position.set(CRX - 3.0, G + 94.4, CRZ)
          cjib.castShadow = hi
          staticRoot.add(cjib)
          for (const bx of [CRX - 4.6, CRX - 5.4]) {
            const ballast = new THREE.Mesh(boxGeo, concreteM)
            ballast.scale.set(0.8, 1.1, 1.2)
            ballast.position.set(bx, G + 93.6, CRZ)
            ballast.castShadow = hi
            staticRoot.add(ballast)
          }
          const cab = new THREE.Mesh(boxGeo, rustM)
          cab.scale.set(1.3, 1.5, 1.2)
          cab.position.set(CRX + 1.5, G + 93.6, CRZ)
          cab.castShadow = hi
          staticRoot.add(cab)
          const apex = new THREE.Mesh(boxGeo, steelDkM)
          apex.scale.set(0.5, 2.2, 0.5)
          apex.position.set(CRX, G + 96.4, CRZ)
          apex.castShadow = hi
          staticRoot.add(apex)
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 92.5, 6), steelDkM)
          cable.position.set(CRX + 15.5, G + 48.3, CRZ)
          staticRoot.add(cable)
        }
        // кран-люлька (у крюка крана, север стройки; остановки
        // ЗЕМЛЯ ↔ СТРЕЛА 89 м — второй вертикальный маршрут)
        {
          const KX = 477.5, KZ = 415
          const cage2 = new THREE.Group()
          cage2.position.set(KX, G, KZ)
          const fl2 = new THREE.Mesh(boxGeo, rustM)
          fl2.scale.set(1.6, 0.22, 1.6)
          fl2.position.set(0, -0.11, 0)
          fl2.castShadow = hi; fl2.receiveShadow = hi
          cage2.add(fl2)
          const dp2 = new THREE.Mesh(boxGeo, plankM)
          dp2.scale.set(1.5, 0.05, 1.5)
          dp2.position.set(0, 0.025, 0)
          dp2.receiveShadow = hi
          cage2.add(dp2)
          const hanger = new THREE.Mesh(boxGeo, steelDkM)
          hanger.scale.set(0.1, 1.15, 0.1)
          hanger.position.set(0, 0.62, 0)
          cage2.add(hanger)
          const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), rustM)
          arm2.position.set(0, 1.28, 0)
          cage2.add(arm2)
          for (const ry of [1.05, 0.55]) {
            const rail2 = new THREE.Mesh(boxGeo, rustM)
            rail2.scale.set(1.6, 0.07, 0.07)
            rail2.position.set(0, ry, 0.75)
            cage2.add(rail2)
          }
          for (const px of [-0.74, 0.74]) {
            for (const pz of [-0.72, 0.72]) {
              const post2 = new THREE.Mesh(boxGeo, rustM)
              post2.scale.set(0.08, 1.16, 0.08)
              post2.position.set(px, 0.58, pz)
              post2.castShadow = hi
              cage2.add(post2)
            }
          }
          for (const bx of [-0.77, 0.77]) {
            const curb2 = new THREE.Mesh(boxGeo, rustM)
            curb2.scale.set(0.07, 0.34, 1.6)
            curb2.position.set(bx, 0.17, 0)
            curb2.add(curb2)
          }
          for (const cy of [0.86, 0.45]) {
            for (const px of [-0.5, 0, 0.5]) {
              const ch2 = new THREE.Mesh(boxGeo, steelM)
              ch2.scale.set(0.045, 0.06, 1.5)
              ch2.position.set(px, cy, -0.75)
              cage2.add(ch2)
            }
          }
          scene.add(cage2)
          const floorCol2: Collider = { kind: 'box', cx: KX, cz: KZ, y0: G - 0.22, y1: G, hx: 0.8, hz: 0.8 }
          const railCol2: Collider = { kind: 'box', cx: KX, cz: KZ + 0.75, y0: G, y1: G + 1.08, hx: 0.8, hz: 0.035 }
          const curb2W: Collider = { kind: 'box', cx: KX - 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 }
          const curb2E: Collider = { kind: 'box', cx: KX + 0.77, cz: KZ, y0: G, y1: G + 0.34, hx: 0.035, hz: 0.8 }
          dynamicColliders.push(floorCol2, railCol2, curb2W, curb2E)
          HOISTS.push({
            x: KX, z: KZ, baseY: G,
            stops: [G, G + 89], floors: [0, 89],
            stopIdx: 0, dir: 1, moving: false, targetY: G, speed: 3.2,
            cageY: G, cage: cage2,
            floorCol: floorCol2, railCol: railCol2, curbColW: curb2W, curbColE: curb2E,
            crane: true,
          })
        }

        // ---- ЗАБОР стройплощадки (плиты 2.4×2.6; ворота юг/запад) ----
        const fenceLine = (x0: number, z0: number, x1: number, z1: number, gateLo: number, gateHi: number) => {
          const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0)
          const len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0)
          const n = Math.max(1, Math.round(len / 2.4))
          const ux = (x1 - x0) / n, uz = (z1 - z0) / n
          for (let i = 0; i < n; i++) {
            const cx = x0 + ux * (i + 0.5), cz = z0 + uz * (i + 0.5)
            const along = horiz ? cx : cz
            if (along > gateLo && along < gateHi) continue
            addWall(cx, G + 1.3, cz, horiz ? 2.4 : 0.15, 2.6, horiz ? 0.15 : 2.4, 0, concreteDkM)
          }
        }
        fenceLine(454, 410, 502, 410, 9999, -9999)   // север — глухая
        fenceLine(502, 410, 502, 446, 9999, -9999)   // восток — глухая
        fenceLine(454, 446, 502, 446, 475, 479)      // юг — ворота к берегу
        fenceLine(454, 410, 454, 446, 426, 430)      // запад — ворота от Ж-ска
        // створки ворот (приоткрыты, без коллайдера)
        for (const [gx, gz, rot] of [[454.6, 426.9, 0.55], [454.6, 429.1, -0.55], [475.9, 446.4, 0.5], [478.1, 446.4, -0.5]] as [number, number, number][]) {
          const leaf = new THREE.Mesh(boxGeo, steelM)
          leaf.scale.set(1.95, 2.2, 0.1)
          leaf.position.set(gx, G + 1.15, gz)
          leaf.rotation.y = rot
          leaf.castShadow = hi
          staticRoot.add(leaf)
        }
        // щит-паспорт стройки у западных ворот
        const board = textPanel(2.6, 1.5, (gc, w2, h2) => {
          gc.fillStyle = '#8a6a42'; gc.fillRect(0, 0, w2, h2)
          gc.strokeStyle = '#3a2a18'; gc.lineWidth = 6
          gc.strokeRect(7, 7, w2 - 14, h2 - 14)
          gc.fillStyle = '#ffdc9e'
          gc.font = 'bold 42px Arial'; gc.textAlign = 'center'; gc.textBaseline = 'middle'
          gc.fillText('ВЫСОТКА', w2 / 2, 34)
          gc.font = 'bold 24px Arial'
          gc.fillText('БАШНЯ · 22 ЭТАЖА', w2 / 2, 70)
          gc.fillStyle = '#e8d7b0'
          gc.font = 'bold 20px Arial'
          gc.fillText('сдача: IV кв. — отменена', w2 / 2, 100)
          gc.fillText('22 этажа · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)
        })
        board.position.set(452.9, G + 1.9, 428)
        board.rotation.y = -Math.PI / 2
        staticRoot.add(board)

        // ---- БЫТОВКА (вагончик у северной плиты, лут внутри) ----
        {
          const bx = 494, bz = 413.6, bw = 6, bd = 2.6, bh = 2.5
          addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM)   // север
          addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM)   // юг
          addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)  // запад
          addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
          addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
          addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM)
          const doorV2 = new THREE.Mesh(boxGeo, darkM)
          doorV2.scale.set(0.3, 1.9, 1.2)
          doorV2.position.set(bx + bw / 2, G + 0.95, bz)
          staticRoot.add(doorV2)
          const roof2 = new THREE.Mesh(boxGeo, steelDkM)
          roof2.scale.set(bw + 0.5, 0.12, bd + 0.5)
          roof2.position.set(bx, G + bh + 0.06, bz)
          roof2.castShadow = hi
          staticRoot.add(roof2)
          const win2 = new THREE.Mesh(boxGeo, darkM)
          win2.scale.set(0.06, 0.7, 1.1)
          win2.position.set(bx - bw / 2 - 0.05, G + 1.9, bz)
          staticRoot.add(win2)
          prop2(bx - 1.5, bz, 1.1, 0.5, 0.6, crateM, true)
          prop2(bx + 0.5, bz + 0.5, 0.9, 0.4, 0.6, sackM, false)
        }

        // ---- реквизит площадки: песок/кирпичи/поддоны ----
        {
          const sand = new THREE.Mesh(boxGeo, sackM)
          sand.scale.set(3.2, 1.0, 2.4)
          sand.position.set(462.5, G + 0.5, 434)
          sand.castShadow = hi; sand.receiveShadow = hi
          staticRoot.add(sand)
          colliders.push({ kind: 'box', cx: 462.5, cz: 434, y0: G, y1: G + 1.0, hx: 1.6, hz: 1.2 })
          prop2(457.5, 414.5, 1.2, 0.15, 1.0, plankM, true)
          prop2(458.3, 415.8, 1.1, 0.3, 0.8, plankM, true)
          prop2(497.5, 441.5, 1.2, 0.15, 1.0, plankM, true)
          for (const [kx, kz] of [[495.5, 413.5], [498.2, 414.2]] as [number, number][]) {
            prop2(kx, kz, 0.9, 0.62, 0.9, crateM, true)
          }
        }

        // ---- БЫТОВОЙ ГОРОДОК у южных ворот + КТП + прожекторы ----
        // (сохранён из v66 без изменений: прорабская/столовая/душ/
        // сушилка/штабель; КТП у северной бытовки; прожекторы у ворот)
        {
          const WAG = (bx: number, bz: number, doorWest: boolean) => {
            const bw = 6, bd = 2.6, bh = 2.5
            addWall(bx, G + bh / 2, bz - bd / 2, bw, bh, 0.25, 0, steelM)
            addWall(bx, G + bh / 2, bz + bd / 2, bw, bh, 0.25, 0, steelM)
            if (doorWest) {
              addWall(bx + bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)
              addWall(bx - bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
              addWall(bx - bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
              addWall(bx - bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM)
            } else {
              addWall(bx - bw / 2, G + bh / 2, bz, 0.25, bh, bd, 0, steelM)
              addWall(bx + bw / 2, G + bh / 2, bz - 0.95, 0.25, bh, 0.7, 0, steelM)
              addWall(bx + bw / 2, G + bh / 2, bz + 0.95, 0.25, bh, 0.7, 0, steelM)
              addWall(bx + bw / 2, G + 1.9 + (bh - 1.9) / 2, bz, 0.25, bh - 1.9, 1.2, 0, steelM)
            }
            const roofW = new THREE.Mesh(boxGeo, steelDkM)
            roofW.scale.set(bw + 0.5, 0.12, bd + 0.5)
            roofW.position.set(bx, G + bh + 0.06, bz)
            roofW.castShadow = hi
            staticRoot.add(roofW)
            const winW = new THREE.Mesh(boxGeo, darkM)
            winW.scale.set(0.06, 0.7, 1.1)
            winW.position.set(bx + (doorWest ? bw / 2 + 0.05 : -bw / 2 - 0.05), G + 1.9, bz)
            staticRoot.add(winW)
            const leafW = new THREE.Mesh(boxGeo, rustM)
            leafW.scale.set(0.1, 1.84, 1.14)
            leafW.position.set(0, 0, 0.57)
            leafW.castShadow = hi
            const hingeW = new THREE.Group()
            hingeW.position.set(bx + (doorWest ? -bw / 2 - 0.15 : bw / 2 + 0.15), G + 0.99, bz - 0.55)
            hingeW.rotation.y = doorWest ? -0.9 : 0.9
            hingeW.add(leafW)
            const handleW = new THREE.Mesh(boxGeo, darkM)
            handleW.scale.set(0.05, 0.05, 0.22)
            handleW.position.set(doorWest ? 0.09 : -0.09, 0.03, 1.0)
            hingeW.add(handleW)
            staticRoot.add(hingeW)
          }
          WAG(487, 452.5, true)    // ПРОРАБСКАЯ — дверь на запад
          WAG(472, 452.5, false)   // СТОЛОВАЯ — дверь на восток
          prop2(488.2, 451.6, 1.1, 0.75, 0.6, crateM, true, G)
          prop2(485.2, 453.4, 0.9, 0.45, 0.5, sackM, false, G)
          for (const dx of [-1.4, 1.4]) {
            prop2(472 + dx, 451.9, 1.6, 0.75, 0.55, plankM, true, G)
            prop2(472 + dx, 453.1, 1.6, 0.45, 0.25, plankM, true, G + 0.75)
            prop2(472 + dx, 450.7, 1.6, 0.45, 0.25, plankM, true, G + 0.75)
          }
          // душ-каркас с баком
          {
            const dx0 = 462, dz0 = 451.2
            for (const [ox, oz] of [[-1.0, -1.0], [1.0, -1.0], [-1.0, 1.0], [1.0, 1.0]] as [number, number][]) {
              addWall(dx0 + ox, G + 1.2, dz0 + oz, 0.12, 2.4, 0.12, 0, steelM)
            }
            for (const s of [-1, 1]) {
              const brace2 = new THREE.Mesh(boxGeo, steelM)
              brace2.scale.set(2.12, 0.09, 0.09)
              brace2.position.set(dx0, G + 2.3, dz0 + s)
              staticRoot.add(brace2)
            }
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12), steelDkM)
            tank.position.set(dx0, G + 2.95, dz0)
            tank.castShadow = hi
            staticRoot.add(tank)
            for (const s of [-1, 1]) {
              const curt = new THREE.Mesh(boxGeo, lam(0xc9d6dd))
              curt.scale.set(2.0, 1.9, 0.05)
              curt.position.set(dx0, G + 1.15, dz0 + s * 0.98)
              staticRoot.add(curt)
            }
          }
          // сушилка-стенд
          {
            const sx0 = 495.5, sz0 = 451.5
            for (const px of [sx0 - 1.2, sx0 + 1.2]) {
              addWall(px, G + 1.1, sz0, 0.1, 2.2, 0.1, 0, steelM)
            }
            for (const ry of [2.05, 1.45]) {
              const bar2 = new THREE.Mesh(boxGeo, steelM)
              bar2.scale.set(2.4, 0.07, 0.07)
              bar2.position.set(sx0, G + ry, sz0)
              staticRoot.add(bar2)
            }
            const rags: [number, number, number][] = [[-0.8, 0.62, 0xc9d6dd], [-0.2, 0.55, 0xd9c9b8], [0.45, 0.66, 0xb98f6a], [0.95, 0.5, 0xc9d6dd]]
            for (const [rx, rw, col] of rags) {
              const rag = new THREE.Mesh(boxGeo, lam(col))
              rag.scale.set(rw, 1.15, 0.04)
              rag.position.set(sx0 + rx, G + 1.45, sz0)
              staticRoot.add(rag)
            }
          }
          // штабель плит у южных ворот
          prop2(470.5, 448.6, 2.8, 0.5, 1.2, concreteDkM, true, G)
          prop2(470.5, 447.7, 2.6, 0.5, 1.1, concreteDkM, true, G + 0.5)
          prop2(473.5, 448.3, 1.2, 0.15, 1.0, plankM, true, G)
          // КТП + кабель-лоток
          {
            const kx0 = 497.5, kz0 = 418.2
            addWall(kx0, G + 0.95, kz0, 1.8, 1.9, 1.6, 0, concreteDkM)
            for (let ly = 0.35; ly < 1.6; ly += 0.42) {
              const vent = new THREE.Mesh(boxGeo, steelDkM)
              vent.scale.set(1.5, 0.1, 0.06)
              vent.position.set(kx0, G + ly, kz0 - 0.81)
              staticRoot.add(vent)
            }
            const doorK = new THREE.Mesh(boxGeo, darkM)
            doorK.scale.set(0.7, 1.7, 0.08)
            doorK.position.set(kx0 + 0.55, G + 0.87, kz0 + 0.81)
            staticRoot.add(doorK)
            for (let i = 0; i < 4; i++) {
              const tray = new THREE.Mesh(boxGeo, steelDkM)
              tray.scale.set(0.16, 0.1, 1.15)
              tray.position.set(497.15 - i * 0.9, G + 2.6, 417.2 - i * 1.2)
              staticRoot.add(tray)
            }
            const insul = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), lam(0xb8c4c9))
            insul.position.set(497.15, G + 2.85, 417.2)
            staticRoot.add(insul)
          }
          // прожекторные мачты у ворот
          for (const [mx0, mz0] of [[455.5, 424.8], [477, 447.6]] as [number, number][]) {
            const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.5, 8), steelM)
            mast2.position.set(mx0, G + 2.75, mz0)
            mast2.castShadow = hi
            staticRoot.add(mast2)
            colliders.push({ kind: 'cylinder', cx: mx0, cz: mz0, y0: G, y1: G + 5.5, r: 0.16 })
            const head2 = new THREE.Mesh(boxGeo, steelDkM)
            head2.scale.set(0.55, 0.3, 0.35)
            head2.position.set(mx0, G + 5.55, mz0)
            head2.castShadow = hi
            staticRoot.add(head2)
            const glow2 = new THREE.Mesh(boxGeo, lampM)
            glow2.scale.set(0.5, 0.22, 0.3)
            glow2.position.set(mx0, G + 5.42, mz0 - 0.03)
            staticRoot.add(glow2)
          }
        }

        // ---- ЛУТ (градиент: выше — жирнее) ----
        lootSpots.push({ x: 471, z: 426.5, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 484, z: 429, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 476, z: 431.5, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 481, z: 425, y: G + 0.45, tier: 'mid', inside: true })
        // ярусы 8-го (G+24) и 15-го (G+45) этажей — «палубы» лута
        lootSpots.push({ x: 466.5, z: 430, y: G + 24.25, tier: 'mid', inside: false })
        lootSpots.push({ x: 482, z: 434.2, y: G + 24.25, tier: 'mid', inside: false })
        lootSpots.push({ x: 487, z: 429, y: G + 24.25, tier: 'mid', inside: false })
        lootSpots.push({ x: 466.5, z: 432, y: G + 45.25, tier: 'mid', inside: false })
        lootSpots.push({ x: 482, z: 434.2, y: G + 45.25, tier: 'mid', inside: false })
        lootSpots.push({ x: 487, z: 429, y: G + 45.25, tier: 'military', inside: false })
        // крыша: военный лут — ГАРАНТИРОВАН (сдвиг rand-потока v66)
        lootSpots.push({ x: 470, z: 429, y: G + 69.55, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: 477, z: 433.5, y: G + 69.55, tier: 'military', inside: false, guaranteed: true })
        lootSpots.push({ x: 486.5, z: 431.5, y: G + 69.55, tier: 'mid', inside: false })
        // аптечка у будки ВШЭ (ГАРАНТИР, forceId medkit)
        lootSpots.push({ x: 486.6, z: 424.5, y: G + 69.55, tier: 'mid', inside: false, guaranteed: true, forceId: 'medkit' })
        // бытовка — 2 common
        lootSpots.push({ x: 492.5, z: 413.6, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 495.2, z: 414.5, y: G + 0.45, tier: 'common', inside: true })
        // бытовой городок
        lootSpots.push({ x: 485.2, z: 453.4, y: G + 0.45, tier: 'mid', inside: true })
        lootSpots.push({ x: 488.6, z: 453.2, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 470.6, z: 453.3, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 473.4, z: 453.3, y: G + 0.45, tier: 'common', inside: true })
        lootSpots.push({ x: 469.2, z: 447.7, y: G + 0.45, tier: 'common', inside: false })
      }

"""

open(SRC, 'w', encoding='utf-8').write(head + NEW + tail)
print('OK: заменено', len(old), '→', len(NEW), 'символов')
print('проверки: ДОЛГОСТРОЙ остался в:', [i for i in [src.count('ДОЛГОСТРОЙ')] ])
