// юнит-проверка масштаба/ориентации без браузера:
// 1) егоза: barbed_spool 33.28×163.79×33.02 ед → k=0.72/33.28 → segLen=3.55 м
// 2) отбойник: yaw для оси моста (ux,uz) — проверить формулой
import * as THREE from 'three'
// === ЕГОЗА ===
const DIA0 = Math.max(33.28, 33.02), LEN0 = 163.79
const targetD = 0.72
const k = targetD / DIA0
const segLen = LEN0 * k
console.log('ЕГОЗА: k =', k.toFixed(4), '| секция =', segLen.toFixed(2), 'м | диаметр =', (DIA0 * k).toFixed(2), 'м')
// после rotateZ(-90) и scale(k): длина ляжет по X: LEN0*k=segLen ✓
// === ОТБОЙНИК ===
// ось моста (ux,uz); yaw = atan2(-uz, ux); проверить: rotation.y=yaw
// поворачивает +X модели → (cos yaw, 0, -sin yaw) — должно = (ux, uz)
for (const [ux, uz, name] of [[0, 1, 'мост на юг (+Z)'], [1, 0, 'мост на восток (+X)'], [0.707, 0.707, 'мост на ЮВ'], [-1, 0, 'мост на запад']]) {
  const yaw = Math.atan2(-uz, ux)
  const dirX = Math.cos(yaw), dirZ = -Math.sin(yaw)
  const ok = Math.abs(dirX - ux) < 1e-9 && Math.abs(dirZ - uz) < 1e-9
  console.log(`ОТБОЙНИК ${name}: yaw=${yaw.toFixed(2)} → +X модели =(${dirX.toFixed(2)}, ${dirZ.toFixed(2)}) совпадает с осью: ${ok ? '✓' : '✗ ОШИБКА'}`)
}
// СТАРАЯ формула (баг):
for (const [ux, uz] of [[0, 1], [1, 0]]) {
  const yawOld = Math.atan2(ux, uz)
  const dirX = Math.cos(yawOld), dirZ = -Math.sin(yawOld)
  console.log(`старая формула ось(${ux},${uz}): +X=(${dirX.toFixed(2)},${dirZ.toFixed(2)}) — ${Math.abs(dirX-ux)<1e-9 ? '✓' : '✗ боком (репорт юзера)'}`)
}
