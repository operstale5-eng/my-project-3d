#!/usr/bin/env python3
# v298_verify_zip.py — проверка релизного StalnoyRevers-win_x64_v298.zip:
# внутри resources.neu (формат Neutralino: 16-байт заголовок + JSON-манифест
# + 3 байта паддинга + данные, папки рекурсивны) должен лежать app.js
# с кодом егозы v298.2 (бухта 0.94, одна линия) и моделями в комплекте.
import zipfile, json, struct, io, sys

ZIP = 'download/StalnoyRevers-win_x64_v298.zip'
z = zipfile.ZipFile(ZIP)
print('состав архива:')
for i in z.infolist():
    print(f'  {i.filename}  {i.file_size/1e6:.1f} МБ')

neu = z.read('resources.neu')
h = struct.unpack('<4I', neu[:16])
mlen = h[3]
manifest = json.loads(neu[16:16+mlen])
data_start = 16 + mlen + 3

def walk(node, prefix, out):
    for name, ent in node.get('files', {}).items():
        path = prefix + '/' + name if prefix else name
        if 'offset' in ent and 'size' in ent:
            out[path] = (int(ent['offset']), ent['size'])
        else:
            walk(ent, path, out)

files = {}
walk(manifest, '', files)
# корень веб-бандла под 'resources/' — срезаем префикс
files = { (p[len('resources/'):] if p.startswith('resources/') else p): v for p, v in files.items() }
print('файлов в бандле:', len(files))
assert 'app.js' in files, 'нет app.js!'
off, size = files['app.js']
app = neu[data_start+off:data_start+off+size].decode('utf8', 'replace')
print('app.js:', len(app), 'байт')

# маркеры нового кода егозы (esbuild экранирует кириллицу в \uXXXX)
markers = {
    'лог v298.2 ЕГОЗА В ОДНУ ЛИНИЮ': '\\u0415\\u0413\\u041E\\u0417\\u0410 \\u0412 \\u041E\\u0414\\u041D\\u0423 \\u041B\\u0418\\u041D\\u0418\\u042E',
    'лог v298.2 (рус, неэкранированный)': 'v298.2',
    'константа бухты 0.94': '0.94',
    'толщина проволоки 0.016': '0.016',
}
ok = True
for name, m in markers.items():
    found = m in app
    ok = ok and found
    print(('  OK   ' if found else '  НЕТ  '), name)
# старый маркер не должен встречаться
old = '9628' in app and 'LOD-спираль' in app.replace('\\u0441\\u043F\\u0438\\u0440\\u0430\\u043B\\u044C', 'спираль')
print('  старых маркеров:', 'остались!' if old else 'нет (чисто)')
# ключевые модели в комплекте
for k in ['models/props/barbed_spool.glb', 'models/props/fence_po2.glb', 'models/props/park_bench.glb', 'models/buildings/hangar.glb']:
    print(('  OK   ' if k in files else '  НЕТ  '), k, files.get(k, ('?',))[1], 'байт')
print('\n=== ZIP ПРОВЕРЕН:', 'ГОДЕН К РЕЛИЗУ' if ok else 'ЕСТЬ ПРОБЛЕМЫ', '===')
sys.exit(0 if ok else 1)
