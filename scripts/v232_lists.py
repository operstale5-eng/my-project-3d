#!/usr/bin/env python3
# v232_lists.py — извлечь uid-списки из старых каталогов:
#  (а) постройки v224 (6 моделей — тогда не было токена),
#  (б) природа v178 (14-15 моделей — «не в исходном качестве»)
import json, re

# ---------- (а) v224 постройки ----------
s = open('/home/z/my-project/download/v224_постройки_для_замены.html', encoding='utf-8').read()
uids_b = []
for m in re.finditer(r'sketchfab\.com/3d-models/([a-z0-9-]+?)-?([0-9a-f]{32})', s):
    if m.group(2) not in [u for _, u in uids_b]:
        uids_b.append((m.group(1), m.group(2)))
# названия из <b>…</b> рядом со ссылками — грубая привязка по блокам
blocks = re.split(r'<h[23]', s)
names = {}
for b in blocks:
    for nm in re.findall(r'<b>([^<]{3,70})</b>', b):
        names.setdefault(nm.strip(), None)

# ---------- (б) v178 природа ----------
md = open('/home/z/my-project/download/v178_ссылки_на_растительность.md', encoding='utf-8').read()
uids_n = []
for line in md.split('\n'):
    m = re.search(r'sketchfab\.com/3d-models/([a-z0-9-]+)-([0-9a-f]{32})', line)
    if m and m.group(2) not in [u for _, u in uids_n]:
        title = re.sub(r'[#*`\[\]()]', '', line).strip()[:80]
        uids_n.append((m.group(2), title))

json.dump({
    'buildings': [{'slug': sl, 'uid': u} for sl, u in uids_b],
    'names_v224': list(names.keys())[:20],
    'nature': [{'uid': u, 'title': t} for u, t in uids_n],
}, open('/tmp/v232_lists.json', 'w'), ensure_ascii=False, indent=1)
print('постройки v224:', len(uids_b))
for sl, u in uids_b: print('  ', u, sl[:40])
print('природа v178:', len(uids_n))
for u, t in uids_n: print('  ', u, t[:60])
