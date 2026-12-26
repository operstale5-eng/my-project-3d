#!/usr/bin/env python3
# v254_apply_game.py — повторный запуск game.ts-части патча v254
# (импорт worldPropReady — регэкспом, импорт может быть многострочным),
# плюс поле clipSpin в типе parkAnim. world.ts/props.ts/nature.ts уже
# применены скриптом v254_apply_integration.py — здесь пропускаются.
import re, sys

src = open('scripts/v254_apply_integration.py', encoding='utf-8').read()
head = src[:src.index('# ---------------- world.ts')]
body = src[src.index('# ---------------- game.ts ----------------'):]
body = body[:body.index("print('ВСЁ ПРИМЕНЕНО')")]
head = head.replace(
    "            print(f'!! {path}: НЕ НАЙДЕНО: {a[:70]!r}'); sys.exit(1)",
    "            if b in s: continue\n            print(f'!! {path}: НЕ НАЙДЕНО: {a[:70]!r}'); sys.exit(1)")
body = re.sub(r"    \(\"import \{ loadProps[^\n]*\n[^\n]*\n", "", body)
tail = r'''
s = open('src/lib/game/game.ts', encoding='utf-8').read()
if not re.search(r"\{[^}]*worldPropReady[^}]*\} from './props'", s, re.S):
    s2 = re.sub(r"(import \{[^}]*?buildWorldProp[^}]*?)\} from './props'", r"\1, worldPropReady } from './props'", s, count=1)
    if s2 == s: print('!! game.ts: импорт props не найден'); sys.exit(1)
    open('src/lib/game/game.ts', 'w', encoding='utf-8').write(s2)
    print('ok game.ts import worldPropReady')
for f in ('src/lib/game/rides.ts', 'src/lib/game/world.ts'):
    t = open(f, encoding='utf-8').read()
    if 'clipSpin?: boolean' in t: continue
    m = re.search(r"^(\s+towerSockCone: THREE\.Object3D \| null)[;,]?\s*$", t, re.M)
    if m:
        ind = m.group(1).split('towerSockCone')[0]
        t = t[:m.end()] + "\n" + ind + "clipSpin?: boolean   // v254: карусель-модель крутит клип GLB" + t[m.end():]
        open(f, 'w', encoding='utf-8').write(t)
        print('clipSpin →', f)
print('ВСЁ ПРИМЕНЕНО (game.ts)')
'''
exec(compile(head + body + tail, 'v254_apply_game', 'exec'))
