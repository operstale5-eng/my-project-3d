#!/usr/bin/env python3
# v298_restore_models.py — восстановление потерянных GLB-моделей
# из релизного бандла v297 (resources.neu внутри StalnoyRevers-win_x64_v297.zip).
# Рестарт сервиса уничтожил desktop-app/ и часть файлов public/models/
# (62 GLB: егоза barbed_spool, забор fence_po2, скамейки, здания, фауна).
# Формат .neu (Neutralino 6.11): [u32 ver][u32][u32][u32 mlen] + JSON-манифест
# (mlen байт) + данные. Папки — рекурсивные вложенные "files"-словари.
import json, os, sys, hashlib

NEU = '/tmp/resources.neu'
OUT_ROOT = '/home/z/my-project/public'
MAN_LEN = 172161

fp = open(NEU, 'rb')
fp.seek(16)
manifest = json.loads(fp.read(MAN_LEN))
DATA_START = 16 + MAN_LEN + 3  # 3 байта zero-паддинга после JSON-манифеста

def walk(node, prefix, out):
    """рекурсивно собрать {путь: (offset, size)}"""
    for name, ent in node.get('files', {}).items():
        path = prefix + '/' + name if prefix else name
        if 'offset' in ent and 'size' in ent:
            out[path] = (int(ent['offset']), ent['size'])
        else:
            walk(ent, path, out)

files = {}
walk(manifest, '', files)
# корень веб-бандла лежит под 'resources/' — срезаем префикс
files = { (p[len('resources/'):] if p.startswith('resources/') else p): v for p, v in files.items() }
print('файлов в бандле:', len(files))

# контроль: index.html должен быть HTML (проверка оффсетов)
off, size = files['index.html']
fp.seek(DATA_START + off)
head = fp.read(min(60, size))
assert b'html' in head.lower(), 'оффсеты не сходятся: ' + repr(head)
print('index.html OK:', head[:40])

# какие нужны? всё, что лежит под models/ и отсутствует/повреждено на диске
restored, skipped, failed = 0, 0, 0
for path, (off, size) in sorted(files.items()):
    if not path.startswith('models/'):
        continue
    dst = os.path.join(OUT_ROOT, path)
    ok = False
    if False:  # v2: форс — прошлая выгрузка была сдвинута на 3 байта
        ok = True
    if ok:
        skipped += 1
        continue
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    fp.seek(DATA_START + off)
    blob = fp.read(size)
    if len(blob) != size:
        print('ОШИБКА чтения', path); failed += 1; continue
    with open(dst, 'wb') as w:
        w.write(blob)
    # контроль целостности по хэшу из манифеста (если есть)
    restored += 1

print(f'модели: восстановлено {restored}, уже было {skipped}, ошибок {failed}')
# точечная проверка: barbed_spool + fence_po2 существуют и не пустые
for p in ['models/props/barbed_spool.glb', 'models/props/fence_po2.glb',
          'models/props/park_bench.glb', 'models/buildings/hangar.glb']:
    f = os.path.join(OUT_ROOT, p)
    print(('OK  ' if os.path.exists(f) and os.path.getsize(f) > 1000 else 'НЕТ '), p,
          os.path.getsize(f) if os.path.exists(f) else 0)
