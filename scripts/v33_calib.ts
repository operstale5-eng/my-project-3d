// калибровка v33: фактические значения daycycle для тестов
import { dayStateAt, sunAngles, nightKAt, moonDirAt, nightVisionMul, flashVisMul, DAY_KEYS } from '../src/lib/game/daycycle'
import * as THREE from 'three'

const H = 57.29578
console.log('keys:', DAY_KEYS.map(k => k.t).join(','))
for (const p of [0, 0.25, 0.5, 0.66, 0.69, 0.75, 0.78, 0.82, 0.85, 0.86, 0.9, 0.92, 0.95, 1]) {
  const st = dayStateAt(p)
  const { elev } = sunAngles(Math.min(1, p))
  const md = moonDirAt(p, new THREE.Vector3())
  console.log(
    `p=${p.toFixed(2)} sunI=${st.sunI.toFixed(3)} ambI=${st.ambI.toFixed(3)} nightK=${nightKAt(p).toFixed(3)}`,
    `elev=${(elev * H).toFixed(1)}° sunDir.y=${st.sunDir.y.toFixed(3)} moon.y=${md.y.toFixed(3)}`,
    `vis=${nightVisionMul(nightKAt(p)).toFixed(3)} flashOn=${flashVisMul(nightKAt(p), true).toFixed(2)}`,
  )
}
// порог прожекторов: где sunI пересекает 0.72
let prev = 0
for (let p = 0.6; p <= 0.8; p += 0.001) {
  const s = dayStateAt(p).sunI
  if (prev >= 0.72 && s < 0.72) { console.log('searchlight ON p=', p.toFixed(4), ' t=', Math.round(p * 630)); break }
  prev = s
}
// непрерывность палитры
let worst = 0, worstP = 0
let prevC: any = null
for (let p = 0; p <= 1.0001; p += 0.02) {
  const st: any = dayStateAt(p)
  if (prevC) {
    let j = 0
    for (const k of ['top', 'bot', 'sun']) j = Math.max(j, Math.abs(st[k].r - prevC[k].r) + Math.abs(st[k].g - prevC[k].g) + Math.abs(st[k].b - prevC[k].b))
    if (j > worst) { worst = j; worstP = p }
  }
  prevC = st
}
console.log('worst palette jump:', worst.toFixed(3), '@p', worstP.toFixed(2))
// цвета в ключевых точках
for (const p of [0, 0.5, 0.75, 1]) {
  const st: any = dayStateAt(p)
  console.log(`p=${p}: top rgb=${st.top.r.toFixed(2)},${st.top.g.toFixed(2)},${st.top.b.toFixed(2)} bot rgb=${st.bot.r.toFixed(2)},${st.bot.g.toFixed(2)},${st.bot.b.toFixed(2)} water r=${st.waterTint.r.toFixed(2)}`)
}
