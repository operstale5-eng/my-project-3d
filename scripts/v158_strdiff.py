#!/usr/bin/env python3
# v158_strdiff.py — сравнение русских строк опубликованного бандла (v113-v115)
# с нашим текущим кодом: что у них есть, а у нас НЕТ (кандидаты к внедрению).
import re, glob, json

SRC = glob.glob('/home/z/my-project/src/**/*.ts', recursive=True) + \
      glob.glob('/home/z/my-project/src/**/*.tsx', recursive=True)
ours = set()
for f in SRC:
    try:
        ours.add(open(f, encoding='utf-8', errors='replace').read())
    except OSError:
        pass
ours_blob = '\n'.join(ours)

# наши строки в одну кучу (для поиска подстрок)
bundle = open('/home/z/my-project/download/v158/game_7cc579097241f0f4.js',
              encoding='utf-8', errors='replace').read()

# русские строковые литералы из бандла (в кавычках, с " · " и типографикой)
pat = re.compile(r'"([^"\\]*[А-Яа-яЁё][^"\\]*)"')
theirs = set()
for m in pat.finditer(bundle):
    s = m.group(1).strip()
    if len(s) >= 4:
        theirs.add(s)
# экранированные \xb7 (·) в бандле — у нас это обычный символ
theirs_norm = {s.replace('\\xb7', '·').replace('\u00b7', '·') for s in theirs}

missing = []
for s in sorted(theirs_norm):
    t = s.replace('·', '·')
    if t in ours_blob:
        continue
    # допускаем шаблонные вставки ${...} → сравниваем по префиксу до $
    pref = t.split('${')[0][:24]
    if len(pref) >= 8 and pref in ours_blob:
        continue
    missing.append(s)

print('Строк в бандле:', len(theirs_norm))
print('Отсутствуют у нас:', len(missing))
for s in missing[:120]:
    print(' MISS |', s[:110])
