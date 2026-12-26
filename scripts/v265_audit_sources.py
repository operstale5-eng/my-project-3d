#!/usr/bin/env python3
# v265_audit_sources.py — аудит «исходного качества» (отложенная задача v179).
# Репорт юзера (v179): «некоторые модели не в исходном качестве».
# Пайплайн сжатия v179.2: статичные сканы → Draco, анимированные → meshopt,
# текстуры → WebP q82 ≤2048 + атлас 2048 в рантайме.
# Здесь: 1) собрать из GLB extras author/source/title каждого актива,
# 2) вытащить UID Sketchfab, 3) спросить API оригинал (faceCount,
#    textureCount, архив gltf/glb/usdzzip), 4) сравнить с текущим файлом.
import json, os, re, struct, sys, urllib.request

ROOT = '/home/z/my-project/public/models'
TOK = open('/home/z/my-project/.sketchfabtokenc').read().strip()
UID_RE = re.compile(r'sketchfab\.com/3d-models/[^\s]*-([0-9a-f]{32})', re.I)

def glb_json(path):
    with open(path, 'rb') as f:
        head = f.read(20)
        if len(head) < 20 or head[:4] != b'glTF':
            return None
        ln = struct.unpack('<I', head[12:16])[0]
        f.seek(20)
        try:
            return json.loads(f.read(ln))
        except Exception:
            return None

def count_tris(g):
    t = 0
    for m in g.get('meshes', []):
        for p in m.get('primitives', []):
            idx = p.get('indices')
            if idx is not None:
                acc = g['accessors'][idx]
                t += max(0, acc.get('count', 0) - 2) // 3
    return t

rows = []
for dirpath, _, files in os.walk(ROOT):
    for fn in files:
        if not fn.endswith('.glb'):
            continue
        p = os.path.join(dirpath, fn)
        g = glb_json(p)
        if not g:
            continue
        ex = (g.get('asset') or {}).get('extras') or {}
        src = str(ex.get('source') or '')
        uid = UID_RE.search(src)
        rows.append({
            'file': os.path.relpath(p, ROOT),
            'mb': round(os.path.getsize(p) / 1e6, 1),
            'tris': count_tris(g),
            'title': ex.get('title'),
            'author': ex.get('author'),
            'license': (ex.get('license') or '')[:30],
            'uid': uid.group(1) if uid else None,
            'draco': 'KHR_draco_mesh_compression' in (g.get('extensionsUsed') or []),
            'meshopt': 'EXT_meshopt_compression' in (g.get('extensionsUsed') or []),
        })

print(f'GLB-файлов с extras: {len(rows)}')
print(f'с UID Sketchfab: {sum(1 for r in rows if r["uid"])}')
for r in sorted(rows, key=lambda r: r['file']):
    print(f'{r["file"]:<42} {r["mb"]:>7}МБ {r["tris"]:>8} трис {"D" if r["draco"] else " "}{"M" if r["meshopt"] else " "} {str(r["title"])[:28]:<28} uid={"да" if r["uid"] else "—"}')
json.dump(rows, open('/home/z/my-project/scripts/v265_sources.json', 'w'), ensure_ascii=False, indent=1)
print('\n→ scripts/v265_sources.json')
