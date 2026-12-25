#!/usr/bin/env python3
# v216_patch_audio.py — вставляет сэмпл-пути в методы audio.ts:
# первой строкой метода пробуем sfx(); вернул true — сэмпл сыграл,
# return; иначе фоллбэк-синтез (старый код не тронут).
import re

P = 'src/lib/game/audio.ts'
s = open(P).read()

# (метод, sfx-вызов с выравниванием, комментарий)
PATCHES = [
  ("hitmarker() {\n    if (!this.ctx || !this.master) return",
   "hitmarker() {\n    if (this.sfx('hitmarker', 0.7)) return\n    if (!this.ctx || !this.master) return"),
  ("bodyHit() {\n    if (!this.ctx || !this.master) return",
   "bodyHit() {\n    if (this.sfx('bodyhit', 0.8)) return\n    if (!this.ctx || !this.master) return"),
  ("footstep(sprint: boolean) {\n    if (!this.ctx || !this.master) return",
   "footstep(sprint: boolean) {\n    if (this.sfx('footstep_grass', sprint ? 0.5 : 0.34)) return\n    if (!this.ctx || !this.master) return"),
  ("footstepFar(dist: number, dir: number) {\n    if (!this.ctx || !this.master) return",
   "footstepFar(dist: number, dir: number) {\n    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('footstep_gravel', gain * 0.9, pan)) return }\n    if (!this.ctx || !this.master) return"),
  ("hardLanding() {\n    if (!this.ctx || !this.master) return",
   "hardLanding() {\n    if (this.sfx('hard_landing', 0.8)) return\n    if (!this.ctx || !this.master) return"),
  ("metalHit() {\n    if (!this.ctx || !this.master) return",
   "metalHit() {\n    if (this.sfx('metal_hit', 0.75)) return\n    if (!this.ctx || !this.master) return"),
  ("crash(intensity: number) {\n    if (!this.ctx || !this.master) return",
   "crash(intensity: number) {\n    if (this.sfx('crash', Math.min(1, 0.4 + intensity * 0.6))) return\n    if (!this.ctx || !this.master) return"),
  ("reload() {\n    if (!this.ctx || !this.master) return",
   "reload() {\n    if (this.sfx('reload', 0.7)) return\n    if (!this.ctx || !this.master) return"),
  ("pickup() {\n    if (!this.ctx || !this.master) return",
   "pickup() {\n    if (this.sfx('pickup', 0.6)) return\n    if (!this.ctx || !this.master) return"),
  ("eat() {\n    if (!this.ctx || !this.master) return",
   "eat() {\n    if (this.sfx('eat', 0.6)) return\n    if (!this.ctx || !this.master) return"),
  ("door() {\n    if (!this.ctx || !this.master) return",
   "door() {\n    if (this.sfx('door', 0.55)) return\n    if (!this.ctx || !this.master) return"),
  ("smokeHiss() {\n    if (!this.ctx || !this.master) return",
   "smokeHiss() {\n    if (this.sfx('smoke_hiss', 0.5)) return\n    if (!this.ctx || !this.master) return"),
  ("molotovBreak(dist = 0, dir = 0) {\n    if (!this.ctx || !this.master) return",
   "molotovBreak(dist = 0, dir = 0) {\n    { const { pan, gain } = this.panFromDir(dir, dist); if (this.sfx('molo_break', gain, pan)) return }\n    if (!this.ctx || !this.master) return"),
  ("rocketLaunch() {\n    if (!this.ctx || !this.master) return",
   "rocketLaunch() {\n    if (this.sfx('rocket_launch', 0.7)) return\n    if (!this.ctx || !this.master) return"),
  ("parachute() {\n    if (!this.ctx || !this.master) return",
   "parachute() {\n    if (this.sfx('parachute', 0.6)) return\n    if (!this.ctx || !this.master) return"),
]

n = 0
for old, new in PATCHES:
    if old in s:
        s = s.replace(old, new, 1)
        n += 1
    else:
        print('НЕ НАЙДЕНО:', old[:50])
open(P, 'w').write(s)
print(f'патчей: {n}/{len(PATCHES)}')
