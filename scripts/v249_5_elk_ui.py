#!/usr/bin/env python3
"""v249_5_elk_ui.py — ЛОСЬ в HUD/разделке/следах (4 места label + n,
следы-копыта + шире шаг). python -I scripts/v249_5_elk_ui.py"""

P = '/home/z/my-project/src/lib/game/game.ts'
s = open(P, encoding='utf-8').read()
n0 = s

REPL = [
    # (старое, новое)
    ("const label = a.kind === 'deer' ? 'ОЛЕНЬ' : a.kind === 'fox' ? 'ЛИСА' : a.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'",
     "const label = a.kind === 'elk' ? 'ЛОСЬ' : a.kind === 'deer' ? 'ОЛЕНЬ' : a.kind === 'fox' ? 'ЛИСА' : a.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'"),
    ("const label = hitAnimal.kind === 'deer' ? 'ОЛЕНЬ' : hitAnimal.kind === 'fox' ? 'ЛИСА' : hitAnimal.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'",
     "const label = hitAnimal.kind === 'elk' ? 'ЛОСЬ' : hitAnimal.kind === 'deer' ? 'ОЛЕНЬ' : hitAnimal.kind === 'fox' ? 'ЛИСА' : hitAnimal.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'"),
    ("const label = fa.animal.kind === 'deer' ? 'ОЛЕНЬ' : fa.animal.kind === 'fox' ? 'ЛИСА' : fa.animal.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'",
     "const label = fa.animal.kind === 'elk' ? 'ЛОСЬ' : fa.animal.kind === 'deer' ? 'ОЛЕНЬ' : fa.animal.kind === 'fox' ? 'ЛИСА' : fa.animal.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'"),
    ("const n = a.kind === 'deer' ? 3 : a.kind === 'boar' ? 2 : 1",
     "const n = a.kind === 'elk' ? 5 : a.kind === 'deer' ? 3 : a.kind === 'boar' ? 2 : 1"),
    ("const n = hitAnimal.kind === 'deer' ? 3 : hitAnimal.kind === 'boar' ? 2 : 1",
     "const n = hitAnimal.kind === 'elk' ? 5 : hitAnimal.kind === 'deer' ? 3 : hitAnimal.kind === 'boar' ? 2 : 1"),
    ("const kind: FootKind = a.kind === 'deer' || a.kind === 'boar' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'",
     "const kind: FootKind = a.kind === 'deer' || a.kind === 'elk' || a.kind === 'boar' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'"),
    ("const lat = a.kind === 'hare' ? 0.05 : a.kind === 'deer' ? 0.17 : a.kind === 'boar' ? 0.14 : 0.09",
     "const lat = a.kind === 'hare' ? 0.05 : a.kind === 'elk' ? 0.22 : a.kind === 'deer' ? 0.17 : a.kind === 'boar' ? 0.14 : 0.09"),
]
for old, new in REPL:
    c = s.count(old)
    assert c >= 1, 'НЕ НАЙДЕНО: ' + old[:60]
    s = s.replace(old, new)
    print(f'[ok] ×{c}: {new[:58]}...')

assert s != n0
open(P, 'w', encoding='utf-8').write(s)
print('[итог] game.ts обновлён')
