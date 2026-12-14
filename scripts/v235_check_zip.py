#!/usr/bin/env python3
# v235_check_zip.py — проверка дистрибутива перед релизом.
#   python3 scripts/v235_check_zip.py download/StalnoyRevers-win_x64_v235.zip
# Проверяет: целостность архива и вложенного resources.neu, состав, exe (MZ/PE),
# флаг UTF-8 у русских имён, маркеры v235.1 в app.js, наличие моделей и
# декодера Draco, отсутствие служебных/неиспользуемых файлов. Печатает sha256.
import hashlib, io, os, sys, zipfile

p = sys.argv[1]
ok = True


def check(name, cond, info=''):
    global ok
    ok = ok and bool(cond)
    print(('OK   ' if cond else 'FAIL ') + name + (f'   [{info}]' if info else ''))


z = zipfile.ZipFile(p)
check('архив цел (testzip)', z.testzip() is None)
names = z.namelist()
for i in z.infolist():
    print(f'     {i.filename}  {i.file_size} байт  UTF-8-флаг: {bool(i.flag_bits & 0x800)}')
check('состав: exe + resources.neu + README',
      {'StalnoyRevers-win_x64.exe', 'resources.neu'} <= set(names) and any(n.startswith('README') for n in names))
check('нет служебных файлов галереи', not any('_gallery' in n for n in names))
exe = z.read('StalnoyRevers-win_x64.exe')
check('exe — Windows-файл (MZ + PE)', exe[:2] == b'MZ' and b'PE\x00\x00' in exe[:4096], f'{len(exe)} байт')
neu = zipfile.ZipFile(io.BytesIO(z.read('resources.neu')))
check('resources.neu цел (testzip)', neu.testzip() is None)
nn = neu.namelist()
print(f'     файлов в resources.neu: {len(nn)}; первые: {", ".join(nn[:4])}')


def has(n):
    return n in nn


app = neu.read('app.js').decode('utf-8', 'replace') if has('app.js') else ''
for m in ['lootglb_', 'lootfb', '/models/items/', 'massModel', 'vest.glb', 'helmet.glb']:
    check(f'app.js содержит «{m}»', m in app, f'{len(app) // 1024} КБ' if m == 'lootglb_' else '')
for f in ['index.html', 'models/items/vest.glb', 'models/items/helmet.glb', 'models/items/ammo9.glb',
          'models/items/ammo_stack.glb', 'models/items/first_aid_box.glb', 'models/items/pill_bottle.glb',
          'models/items/hexaberry_soda.glb', 'models/items/grenade_rgd_5.glb',
          'models/draco/gltf/draco_decoder.wasm', 'models/draco/gltf/draco_wasm_wrapper.js',
          'fonts/Geist-Regular.ttf']:
    check(f'в resources.neu есть {f}', has(f))
for f in ['models/items/soda_can.glb', 'models/items/frag_se.glb']:
    check(f'в resources.neu нет неиспользуемого {f}', not has(f))
readme = next(n for n in names if n.startswith('README'))
check('README — версия v235', 'v235' in z.read(readme).decode('utf-8'))

h = hashlib.sha256()
with open(p, 'rb') as fh:
    for chunk in iter(lambda: fh.read(1 << 22), b''):
        h.update(chunk)
print('sha256:', h.hexdigest(), '| размер:', os.path.getsize(p), 'байт')
print('ИТОГ:', 'ВСЁ В ПОРЯДКЕ' if ok else 'ЕСТЬ ОШИБКИ')
sys.exit(0 if ok else 1)
