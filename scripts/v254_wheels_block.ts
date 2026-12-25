  // ---- 3) колёса ----
  // v254 «ЧЕСТНЫЕ КОЛЁСА» (репорт: «у БТРа колесо крутится с частями»,
  // «у всех, кроме хаммера, низ колёс неполный», «у БМВ диск и
  // покрышка разъезжаются на повороте и на подъёме»). Один алгоритм
  // для всех машин:
  //  1) стартовые оси: по именам нод (XZ-кластеры вершин) или по
  //     манифестным центрам v147/v150;
  //  2) ФИТ ОСИ по вершинам: шина — кольцо вокруг оси X. Вокруг
  //     истинной оси вершины лежат на радиусе R во всех 12 секторах,
  //     вокруг смещённой — снизу или сверху «пусто»; из равных
  //     берётся ось с МИНИМАЛЬНЫМ R (центр не уезжает вверх в крыло).
  //     Так исправлен манифест мото: задняя ось была на 20 см выше
  //     истины → низ шины не захватывался и оставался в кузове;
  //  3) захват ТРЕУГОЛЬНИКОВ в цилиндр колеса: радиус ≤ 1.04·R,
  //     ширина — полоса протектора по X (+1.2 см на ступицу). Ось,
  //     рычаги и стойки ОСТАЮТСЯ В КУЗОВЕ: прежний срез «всё ближе
  //     1.15 м от центра» тащил их в колесо (БТР крутил рычаги
  //     подвески, wheelR=1.14 при шине 0.65; БМВ — ось). Низ шины
  //     больше не отваливается: старый захват требовал центроид
  //     треугольника в 0.8·R — нижний сегмент шины оставался статичным
  //     в кузове (pickup/мото/велосипед: захвачено 0.82–0.89 R);
  //  4) шина+диск+ступица одного колеса — ОДНА группа с общим
  //     центром (у БМВ они были разными группами с отдельной
  //     подвеской — «диски и покрышки отделяются»). Радиус у каждого
  //     колеса свой (userData.wheelR) — физика ставит колесо на землю
  //     и крутит по нему.
  const wheels: VehProto['wheels'] = []
  const bodyParts: VehProto['bodyParts'] = []
  // под-геометрия по списку вершинных индексов (тройки = треугольники;
  // единый путь для индексных и «сырых» мешей)
  const buildSub = (src: THREE.BufferGeometry, vi: number[]): THREE.BufferGeometry | null => {
    if (!vi.length) return null
    const used: number[] = []
    const remap = new Map<number, number>()
    const idxOut: number[] = new Array(vi.length)
    for (let i = 0; i < vi.length; i++) {
      const old = vi[i]
      let m = remap.get(old)
      if (m === undefined) { m = used.length; used.push(old); remap.set(old, m) }
      idxOut[i] = m
    }
    const out = new THREE.BufferGeometry()
    for (const key of Object.keys(src.attributes)) {
      const attr = src.attributes[key] as THREE.BufferAttribute
      const ArrCtor = (attr.array as unknown as Float32Array).constructor as new (n: number) => ArrayLike<number> & ArrayLike<number>
      const arr = new ArrCtor(used.length * attr.itemSize) as unknown as number[]
      for (let i = 0; i < used.length; i++)
        for (let k = 0; k < attr.itemSize; k++)
          arr[i * attr.itemSize + k] = attr.array[used[i] * attr.itemSize + k]
      out.setAttribute(key, new (attr.constructor as new (a: unknown, is: number) => THREE.BufferAttribute)(arr, attr.itemSize))
    }
    out.setIndex(idxOut)
    return out
  }
  interface Fit { ctr: THREE.Vector3; r: number; hw: number }
  const fits: Fit[] = []
  // кандидаты на геометрию колёс: по именам нод — только «колёсные»
  // ноды, по манифесту — все части (шины у автора живут в узлах кузова)
  const cand: Part[] = fix.wheelsByName ? parts.filter(p => p.wheelish) : fix.wheelsGeo ? parts : []
  const seeds: { x: number; y: number; z: number; rG: number; cols: number[] }[] = []
  const vpos = new THREE.Vector3()
  if (fix.wheelsByName) {
    const CL = rawL * s   // длина машины в метрах — порог кластера
    // v164: порог ≤1.15 м — больше диаметра колеса, но меньше колеи и
    // базы → каждая нода режется на честные колеса (не «бочкой»)
    const CLW = Math.min(CL * 0.8, 1.15)
    const bins = new Map<string, { sx: number; sz: number; n: number }>()
    for (const p of cand) {
      const pa = p.geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pa.count; i++) {
        vpos.fromBufferAttribute(pa, i)
        const key = `${Math.round(vpos.x / 0.5)},${Math.round(vpos.z / 0.5)}`
        const b = bins.get(key) || { sx: 0, sz: 0, n: 0 }
        b.sx += vpos.x; b.sz += vpos.z; b.n++
        bins.set(key, b)
      }
    }
    const cls: { cx: number; cz: number; n: number }[] = []
    for (const b of bins.values()) {
      const cx = b.sx / b.n, cz = b.sz / b.n
      const near = cls.find(cl => Math.hypot(cl.cx - cx, cl.cz - cz) < CLW)
      if (near) { near.cx = (near.cx * near.n + cx * b.n) / (near.n + b.n); near.cz = (near.cz * near.n + cz * b.n) / (near.n + b.n); near.n += b.n }
      else cls.push({ cx, cz, n: b.n })
    }
    for (const cl of cls) {
      // стартовый Y и радиус — по ВЕРТИКАЛИ кластера: рычаги тянут
      // кластер по XZ, но не ниже/выше шины
      let yMin = Infinity, yMax = -Infinity
      for (const p of cand) {
        const pa = p.geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pa.count; i++) {
          vpos.fromBufferAttribute(pa, i)
          if (Math.hypot(vpos.x - cl.cx, vpos.z - cl.cz) < CLW) {
            if (vpos.y < yMin) yMin = vpos.y
            if (vpos.y > yMax) yMax = vpos.y
          }
        }
      }
      const rG = (yMax - yMin) / 2
      if (!(rG > 0.05)) continue
      seeds.push({ x: cl.cx, y: (yMin + yMax) / 2, z: cl.cz, rG, cols: [Math.max(1.6 * rG, 0.9)] })
    }
  } else if (fix.wheelsGeo) {
    // v165 «ЖИВЫЕ КОЛЁСА». Система координат центров: pickup —
    // ФИНАЛЬНАЯ (метры), truck — 'oriented' (после ориентации, БЕЗ
    // повторного orient — v165 фикс двойного поворота), moto/bike —
    // СЫРАЯ (orient + масштаб + сдвиг).
    const WC = fix.wheelsGeo.map((w) => {
      let cw: THREE.Vector3
      let r: number
      if (fix.wheelsIn === 'final') {
        r = w.r
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2])
      } else if (fix.wheelsIn === 'oriented') {
        r = w.r * s
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2]).applyMatrix4(M)
      } else {
        r = w.r * s
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2]).applyMatrix4(orient).applyMatrix4(M)
      }
      return { cw, r }
    })
    // центр и радиус — ИЗ МАНИФЕСТА (выверены по запечённым моделям
    // v147/v150: низ шин стоит на y=0): поиски «кольца» вокруг колеса
    // здесь ловят крыло и раму — колесо у автора живёт в узлах кузова
    for (const w of WC) seeds.push({ x: w.cw.x, y: w.cw.y, z: w.cw.z, rG: w.r, cols: [] })
  }
  const SEC = 12
  for (const seed of seeds) {
    const colR = (col: number) => {
      const px: number[] = [], py: number[] = [], pz: number[] = []
      for (const p of cand) {
        const pa = p.geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pa.count; i++) {
          vpos.fromBufferAttribute(pa, i)
          if (Math.hypot(vpos.x - seed.x, vpos.z - seed.z) < col) { px.push(vpos.x); py.push(vpos.y); pz.push(vpos.z) }
        }
      }
      return { px, py, pz }
    }
    let best = { cy: seed.y, cz: seed.z, r: seed.rG, cover: 1 }
    let col = { px: [] as number[], py: [] as number[], pz: [] as number[] }
    for (const cr of seed.cols) {
      const c = colR(cr)
      if (c.px.length < 40) continue
      col = c
      // кольцо вокруг оси (cy, cz): R — медиана максимумов радиуса по
      // 12 секторам (крыло/соседнее колесо портят 1–2 сектора — медиана
      // их не замечает), cover — доля секторов, где кольцо есть
      const evalC = (px: number[], py: number[], pz: number[], cy: number, cz: number): { r: number; cover: number } | null => {
        const mx = new Float64Array(SEC)
        const cnt = new Uint16Array(SEC)
        for (let i = 0; i < px.length; i++) {
          const dy = py[i] - cy, dz = pz[i] - cz
          const rad = Math.sqrt(dy * dy + dz * dz)
          let an = Math.atan2(dz, dy) / (Math.PI * 2) + 0.5
          if (an >= 1) an -= 1
          const s = Math.min(SEC - 1, Math.floor(an * SEC))
          cnt[s]++
          if (rad > mx[s]) mx[s] = rad
        }
        const m: number[] = []
        for (let s = 0; s < SEC; s++) if (cnt[s] > 0) m.push(mx[s])
        if (m.length < SEC - 2) return null
        m.sort((a, b) => a - b)
        const r = m[Math.floor(m.length / 2)]
        if (r < 0.35 * seed.rG || r > 1.6 * seed.rG) return null
        let cov = 0
        for (let s = 0; s < SEC; s++) if (cnt[s] > 0 && mx[s] >= r * 0.9) cov++
        return { r, cover: cov / SEC }
      }
      const sweep = (y0: number, y1: number, ys: number, z0: number, z1: number, zs: number) => {
        for (let cy = y0; cy <= y1 + 1e-9; cy += ys) {
          for (let cz = z0; cz <= z1 + 1e-9; cz += zs) {
            const e = evalC(c.px, c.py, c.pz, cy, cz)
            if (!e) continue
            if (e.cover > best.cover + 1e-6 || (Math.abs(e.cover - best.cover) <= 1e-6 && e.r < best.r - 1e-4)) best = { cy, cz, r: e.r, cover: e.cover }
          }
        }
      }
      // грубый проход, затем точный вокруг лучшего
      const st = seed.rG / 10
      sweep(seed.y - 0.8 * seed.rG, seed.y + 0.4 * seed.rG, st, seed.z - 0.45 * seed.rG, seed.z + 0.45 * seed.rG, st)
      const fs = seed.rG / 60
      sweep(best.cy - st, best.cy + st, fs, best.cz - st, best.cz + st, fs)
      if (best.cover >= 0.9) break      // кольцо полное — шире не нужно
    }
    if (!col.px.length) col = colR(1.25 * best.r)
    const px = col.px, py = col.py, pz = col.pz
    if (seed.cols.length && best.cover < 0.6) continue   // кольца здесь нет (лишний центр)
    // полоса протектора по X: перцентили 3/97 кольцевых вершин
    // (радиус ≥0.8R — ось/рычаги у ступицы в них не попадают; крыло
    // шире шины не более чем на 2–3 см и отсекается радиусом при захвате)
    const ring: number[] = []
    for (let i = 0; i < px.length; i++) if (Math.hypot(py[i] - best.cy, pz[i] - best.cz) >= best.r * 0.8) ring.push(px[i])
    let hw = 0.3 * best.r
    let cx = seed.x
    if (ring.length >= 24) {
      ring.sort((a, b) => a - b)
      const lo = ring[Math.floor(ring.length * 0.03)], hi = ring[Math.min(ring.length - 1, Math.floor(ring.length * 0.97))]
      hw = Math.min(Math.max((hi - lo) / 2, 0.12 * best.r), 1.2 * best.r)
      cx = (lo + hi) / 2
    }
    fits.push({ ctr: new THREE.Vector3(cx, best.cy, best.cz), r: best.r, hw })
  }
  // v254 «ОСИ УРОВНЕНЫ»: оси одной машины обязаны лежать на одной
  // горизонтали. У мото ориентация из манифеста наклоняла модель на 7°
  // носом вниз (задняя ось на 20 см выше передней — колесо висело), у
  // БМВ автор задрал нос на 3° (передние шины в 9 см над землёй).
  // Доворачиваем все части вокруг передней оси и заново ставим модель
  // на землю (min y = 0). Джип (перекос осей 1.9% — ниже порога 2.5%)
  // не трогаем
  if (fits.length >= 2) {
    const zf = Math.max(...fits.map(f => f.ctr.z)), zr = Math.min(...fits.map(f => f.ctr.z))
    const meanY = (z: number) => { const a = fits.filter(f => Math.abs(f.ctr.z - z) < 0.3); return a.reduce((q, f) => q + f.ctr.y, 0) / a.length }
    const yf = meanY(zf)
    const dy = meanY(zr) - yf, dz = zr - zf
    if (dz < -0.3 && Math.abs(dy) > 0.025 * Math.abs(dz)) {
      let phi = Math.atan2(dy, dz)
      if (phi > Math.PI / 2) phi -= Math.PI
      if (phi < -Math.PI / 2) phi += Math.PI
      if (Math.abs(phi) < 0.3) {
        // Rx = T(ось) · Rx(φ) · T(−ось)
        const Rx = new THREE.Matrix4().makeTranslation(0, yf, zf)
          .multiply(new THREE.Matrix4().makeRotationX(phi))
          .multiply(new THREE.Matrix4().makeTranslation(0, -yf, -zf))
        for (const p of parts) p.geo.applyMatrix4(Rx)
        const bb2 = new THREE.Box3()
        const vv = new THREE.Vector3()
        for (const p of parts) {
          const pa = p.geo.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < pa.count; i++) { vv.fromBufferAttribute(pa, i); bb2.expandByPoint(vv) }
        }
        const T = new THREE.Matrix4().makeTranslation(0, -bb2.min.y, -(bb2.min.z + bb2.max.z) / 2)
        for (const p of parts) p.geo.applyMatrix4(T)
        for (const f of fits) { f.ctr.applyMatrix4(Rx); f.ctr.applyMatrix4(T) }
      }
    }
  }
  for (let i = 0; i < fits.length; i++) {
    const f = fits[i]
    // ось не у земли — не колесо (баранка в «колёсной» ноде и пр.);
    // для манифестных центров правило не действует — центрам верим
    if (fix.wheelsByName && Math.abs(f.ctr.y - f.r) > 0.35 * f.r + 0.05) { fits.splice(i, 1); i--; continue }
    for (let j = 0; j < i; j++) {
      const g = fits[j]
      if (Math.abs(f.ctr.y - g.ctr.y) < 0.2 * f.r && Math.abs(f.ctr.z - g.ctr.z) < 0.2 * f.r && Math.abs(f.ctr.x - g.ctr.x) < 0.3) { fits.splice(i, 1); i--; break }
    }
  }
  // захват треугольников: треугольник идёт колесу, если ВСЕ три
  // вершины в его цилиндре (v167: «мостики» кузова к колесу
  // отсекаются). Остатки частей — в кузов
  const wheelAcc: { geo: THREE.BufferGeometry; mat: THREE.Material }[][] = fits.map(() => [])
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
  const inCyl = (v: THREE.Vector3, f: Fit) => {
    const dy = v.y - f.ctr.y, dz = v.z - f.ctr.z
    const rad = Math.sqrt(dy * dy + dz * dz)
    if (rad > f.r * 1.03 + 0.01) return false
    const dx = Math.abs(v.x - f.ctr.x)
    return dx <= f.hw + 0.012 || (dx <= f.hw + 0.04 && rad >= f.r * 0.55)
  }
  for (const p of cand) {
    const pa = p.geo.attributes.position as THREE.BufferAttribute
    const ia = p.geo.index ? (p.geo.index.array as ArrayLike<number>) : null
    const triN = ia ? Math.floor(ia.length / 3) : Math.floor(pa.count / 3)
    if (triN === 0) { bodyParts.push({ geo: p.geo, mat: p.mat }); continue }
    const buckets: number[][] = fits.map(() => [])
    const restT: number[] = []
    for (let t = 0; t < triN; t++) {
      const a = ia ? ia[t * 3] : t * 3
      const b = ia ? ia[t * 3 + 1] : t * 3 + 1
      const c = ia ? ia[t * 3 + 2] : t * 3 + 2
      A.fromBufferAttribute(pa, a); B.fromBufferAttribute(pa, b); C.fromBufferAttribute(pa, c)
      let hit = -1
      for (let wi = 0; wi < fits.length; wi++) {
        const f = fits[wi]
        if (inCyl(A, f) && inCyl(B, f) && inCyl(C, f)) { hit = wi; break }
      }
      if (hit >= 0) buckets[hit].push(a, b, c)
      else restT.push(a, b, c)
    }
    for (let wi = 0; wi < fits.length; wi++) {
      const g = buckets[wi].length >= 9 ? buildSub(p.geo, buckets[wi]) : null
      if (g) wheelAcc[wi].push({ geo: g, mat: p.mat })
      else if (buckets[wi].length) for (let k = 0; k < buckets[wi].length; k += 3) restT.push(buckets[wi][k], buckets[wi][k + 1], buckets[wi][k + 2])
    }
    const rest = buildSub(p.geo, restT)
    if (rest) bodyParts.push({ geo: rest, mat: p.mat })
  }
  for (let wi = 0; wi < fits.length; wi++) {
    if (!wheelAcc[wi].length) continue
    wheels.push({ name: `wheel_${wheels.length}`, parts: wheelAcc[wi], r: fits[wi].r, ctr: fits[wi].ctr.clone() })
  }
  for (const p of parts) if (!cand.includes(p)) bodyParts.push({ geo: p.geo, mat: p.mat })
