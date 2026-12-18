#!/usr/bin/env python3
"""v249_3_patch_lite.py — уровни лайт-зонда (#probe?lite=N, только
автотест; в игре флага нет). Полный рендер под swiftshader в песочнице
4 ГБ упирается в лимит cgroup (main-процесс chromium 2.6 ГБ на 25-й
секунде погрузки китов → OOM-kill), поэтому зонд отключает киты:
  lite=1 — кит природы (37 моделей)
  lite=2 — + настоящий арсенал и HQ-фауна (процедурный фолбэк)
  lite=3 — + спавн лута
Мир, расстановка мировых моделей, коллайдеры и паспорт не затронуты."""
P = '/home/z/my-project/src/lib/game/'


def patch(fn, pairs):
    s = open(P + fn, encoding='utf-8').read()
    for old, new in pairs:
        assert s.count(old) == 1, (fn, old[:60], s.count(old))
        s = s.replace(old, new)
    open(P + fn, 'w', encoding='utf-8').write(s)
    print('[ok]', fn, len(pairs))


patch('probe247.ts', [
    ("""/** v249.3: лайт-зонд (#probe?lite=1) — кит природы (37 моделей,
 *  ~1.5 ГБ декодированных текстур) не грузится: полный рендер под
 *  swiftshader в песочнице 4 ГБ укладывается в память только так.
 *  В обычной игре флага нет — на игру не влияет. */
export function probeLite(): boolean {
  if (!probeEnabled()) return false
  const h = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  return h.get('lite') === '1'
}
""",
     """/** v249.3: лайт-зонд (#probe?lite=N) — киты не грузятся, иначе
 *  полный рендер под swiftshader в песочнице 4 ГБ падает по OOM раньше,
 *  чем соберётся паспорт расстановки. Уровни: 1 — без кита природы
 *  (37 моделей, ~1.5 ГБ декодированных текстур); 2 — + без арсенала
 *  и HQ-фауны (остаётся процедурный фолбэк); 3 — + без спавна лута.
 *  В обычной игре флага нет — на игру не влияет. */
export function probeLite(level = 1): boolean {
  if (!probeEnabled()) return false
  const h = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  return (Number(h.get('lite')) || 0) >= level
}
"""),
])

patch('game.ts', [
    ("    loadRealGuns()\n    // v171 «KENNEY-ПРИРОДА»",
     "    if (!probeLite(2)) loadRealGuns()   // v249.3: лайт-зонд lite=2 — без арсенала\n    // v171 «KENNEY-ПРИРОДА»"),
    ("    this.fauna.requestHQ()\n",
     "    if (!probeLite(2)) this.fauna.requestHQ()   // v249.3: лайт-зонд lite=2 — процедурная фауна\n"),
    ("    this.loot.spawnAll(this.world.lootSpots)\n",
     "    if (!probeLite(3)) this.loot.spawnAll(this.world.lootSpots)   // v249.3: лайт-зонд lite=3 — без лута\n"),
])
