import os
#!/usr/bin/env python3
"""v179-СВЕРКА: качество 13 nature-моделей против Sketchfab-оригиналов.
Для каждой модели: её UID (из v178-файла ссылок) → API v3/models/{uid}
→ faceCount/vertexCount оригинала. Локально считаем треугольники GLB.
Если локально ≥ 90% оригинала — качество сохранено (Draco/WebP —
сжатие БЕЗ потери геометрии, отличия только в весе).
Выход: таблица в консоль + download/v179_сверка_качества.md"""
import json, struct, os, subprocess, sys

TOKEN = os.environ.get('SF_TOKEN', '')

# ключ → (файл, URL Sketchfab)
MODELS = {
    'oak':        ('oak_scan.glb',    'oak-tree-savernake-forest-e97c98ab3ed0466f8ea08e479472e948'),
    'oak_group':  ('oak_group.glb',   'oak-trees-d841c3bcc5324daebee50f45619e05fc'),
    'pine':       ('pine_scan.glb',   'realistic-pine-d0937b7682e74e359a7b00dbc73d03b7'),
    'birch':      ('birch_scan.glb',  'birch-trees-de6263e5400b4a52a795decf84f06575'),
    'tree_scan':  ('tree_scan.glb',   'tree-scan-free-5f669cbd4a624c648e1bbc1598086a60'),
    'birch_twist':('birch_twist.glb', 'twisted-birch-6fdbf160d2ee4e058da7b16d4443f33c'),
    'oak_wind':   ('oak_wind.glb',    'tree-an-wind-with-animation-d96cc41d54124d28aa78b559e7c26882'),
    'blossom_wind':('blossom_wind.glb','laying-under-a-tree-with-pink-leaves-and-wind-7c256555f2b04315bd301fd42b19be50'),
    'node_oak_wind':('node_oak_wind.glb','tree-animate-f0f9eb5e6c104bbb8e1f41c97019e6f2'),
    'node_tree_wind':('node_tree_wind.glb','tree-wind-system-87a2022bd8ad4c85b4d11825143e4e77'),
    'bush_scan':  ('bush_scan.glb',   'photorealistic-bush-8db54bf299954daa9ee29b233e923672'),
    'grass':      ('grass_scan.glb',  'grass-e58b89ba5b5047338210dbcf730f7b05'),
    'grass_anim': ('grass_anim.glb',  'animated-grass-vegetation-2696dcbc6b3c40a680f13b681f7ea64c'),
    'grass_yard': ('grass_yard.glb',  'yard-grass-3a67e76decc849c694c228eb590a9902'),
}

def local_tris(path):
    """треугольники GLB: сумма index.count/3 (или position.count/3)"""
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        return None
    off = 12
    js = None
    while off + 8 <= len(data):
        clen, ctype = struct.unpack('<II', data[off:off+8])
        if ctype == 0x4E4F534A:
            js = json.loads(data[off+8:off+8+clen])
        off += 8 + clen
    if not js:
        return None
    tris = 0
    for mesh in js.get('meshes', []):
        for prim in mesh.get('primitives', []):
            mode = prim.get('mode', 4)
            if mode not in (4, 5, 6):  # только треугольники/strip/fan
                continue
            if 'indices' in prim:
                acc = js['accessors'][prim['indices']]
                n = acc.get('count', 0)
                tris += n // 3 if mode == 4 else max(0, n - 2)
            else:
                acc = js['accessors'][prim['attributes']['POSITION']]
                n = acc.get('count', 0)
                tris += n // 3
    return tris

rows = []
for key, (fname, slug) in sorted(MODELS.items()):
    path = f'/home/z/my-project/public/models/nature/{fname}'
    local = local_tris(path) if os.path.exists(path) else None
    uid = slug.rsplit('-', 1)[-1] if '-' in slug else slug
    api = json.loads(subprocess.run(
        ['curl', '-s', '--max-time', '20', '-H', f'Authorization: Token {TOKEN}',
         f'https://api.sketchfab.com/v3/models/{uid}'],
        capture_output=True, text=True).stdout or '{}')
    name = api.get('name', '?')
    face_orig = api.get('faceCount')
    vxt_orig = api.get('vertexCount')
    status = ''
    if face_orig and local:
        ratio = local / face_orig
        status = 'OK ≥90%' if ratio >= 0.9 else f'НИЖЕ ОРИГИНАЛА ({ratio:.0%})'
    rows.append((key, fname, name, face_orig, vxt_orig, local, status))

print(f"{'ключ':16} {'локально трис':>14} {'оригинал':>10} {'вердикт':28}")
print('-' * 78)
md = ['# v179: сверка качества nature-моделей с Sketchfab-оригиналами',
      '',
      '| Модель | Файл | Sketchfab | Трис локально | Трис оригинал | Вердикт |',
      '|---|---|---|---|---|---|']
for key, fname, name, face_orig, vxt, local, status in rows:
    print(f"{key:16} {str(local):>14} {str(face_orig):>10} {status:28}")
    md.append(f"| {key} | {fname} | {name[:30]} | {local} | {face_orig} | {status} |")
os.makedirs('/home/z/my-project/download', exist_ok=True)
open('/home/z/my-project/download/v179_сверка_качества.md', 'w').write('\n'.join(md) + '\n')
print('\nтаблица: download/v179_сверка_качества.md')
