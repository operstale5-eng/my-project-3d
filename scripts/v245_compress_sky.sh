#!/usr/bin/env bash
# v245_compress_sky.sh — подготовка небесных моделей v245.
# ЛУНА NASA CGI Moon Kit (Thomas Flynn, CC-BY-4.0): gltf-transform
# simplify падает на 32-мешевой сцене (wasm memory access) — децимация
# скриптом v245_moon_decimate.py (1 032 192 → 51 598 трис), текстура
# 8192×4096 → 2048 JPEG, Draco. GLB собирается вручную (copy у CLI
# раздувал bin). МЛЕЧНЫЙ ПУТЬ (Milky Way Skybox HDRI, CC-BY-4.0):
# сфера-панорама 960 трис, текстура 4096×2048 → 2048×1024 JPEG, Draco.
# ВАЖНО: gltf-transform пишет .bin по uri из JSON (у Sketchfab это
# 'scene.bin'), перезаписывая исходник — bin переизвлекается перед
# каждым шагом. Итог: public/models/sky/{moon,milkyway}.glb.
set -euo pipefail
ROOT=/home/z/my-project
GTC="node --max-old-space-size=3000 $ROOT/node_modules/@gltf-transform/cli/bin/cli.js"
OUT=$ROOT/public/models/sky
mkdir -p "$OUT"

echo "=== 1. ЛУНА: децимация + текстура + Draco ==="
cd /tmp/w245/moon
python3 -I -c "
import zipfile
zipfile.ZipFile('$ROOT/_dl_v245/moon/nasa_cgi_moon_kit.zip').extractall('.')
import os
assert os.path.getsize('scene.bin') == 78443840"
python3 -I "$ROOT/scripts/v245_moon_decimate.py"
# у moon_low.gltf буфер без uri — gltf-transform ищет bin рядом по
# имени документа; кладём его в moon_low.bin вручную
python3 -I -c "
import json
p = '/tmp/w245/moon/moon_low.gltf'
d = json.load(open(p, encoding='utf-8'))
if not d['buffers'][0].get('uri'):
    d['buffers'][0]['uri'] = 'moon_low.bin'
    json.dump(d, open(p, 'w', encoding='utf-8'))"
python3 -I -c "
from PIL import Image
im = Image.open('/tmp/w245/moon/textures/None_baseColor.jpeg').convert('RGB')
im.thumbnail((2048, 2048), Image.LANCZOS)
im.save('/tmp/w245/moon/moon_2k.jpg', quality=88, optimize=True)"
$GTC draco moon_low.gltf moon_ld.gltf --encode-speed 3
python3 -I -c "
import json, struct, os
os.chdir('/tmp/w245/moon')
d = json.load(open('moon_ld.gltf', encoding='utf-8'))
bin_data = open(d['buffers'][0].get('uri', 'moon_low.bin'), 'rb').read()
jpg = open('moon_2k.jpg', 'rb').read()
assert len(bin_data) == d['buffers'][0]['byteLength']
d['buffers'] = [d['buffers'][0], {'byteLength': len(jpg)}]
bvid = len(d['bufferViews'])
d['bufferViews'].append({'buffer': 1, 'byteOffset': 0, 'byteLength': len(jpg)})
d['images'][0]['bufferView'] = bvid
d['images'][0].pop('uri', None)
d['buffers'][0].pop('uri', None)
js = json.dumps(d, ensure_ascii=False).encode('utf-8')
js += b' ' * ((4 - len(js) % 4) % 4)
blob = bin_data + jpg
blob += b'\0' * ((4 - len(blob) % 4) % 4)
total = 12 + 8 + len(js) + 8 + len(blob)
out = struct.pack('<4sII', b'glTF', 2, total)
out += struct.pack('<I4s', len(js), b'JSON') + js
out += struct.pack('<I4s', len(blob), b'BIN\x00') + blob
open('$OUT/moon.glb', 'wb').write(out)
print('moon.glb:', total, 'байт')"

echo "=== 2. МЛЕЧНЫЙ ПУТЬ ==="
cd /tmp/w245/milky
python3 -I -c "
import zipfile
zipfile.ZipFile('$ROOT/_dl_v245/milky/milky_way_skybox_hdri_panorama.zip').extractall('.')
assert __import__('os').path.getsize('scene.bin') == 29408"
python3 -I -c "
from PIL import Image
im = Image.open('/tmp/w245/milky/textures/material_emissive.png').convert('RGB')
im.thumbnail((2048, 1024), Image.LANCZOS)
im.save('/tmp/w245/milky/milky_2k.jpg', quality=90, optimize=True)"
python3 -I -c "
import json
d = json.load(open('/tmp/w245/milky/scene.gltf', encoding='utf-8'))
d['images'][0]['uri'] = 'milky_2k.jpg'
json.dump(d, open('/tmp/w245/milky/milky_simp.gltf', 'w', encoding='utf-8'))"
$GTC draco milky_simp.gltf milky_draco.gltf --encode-speed 3
python3 -I -c "
import json, struct, os
os.chdir('/tmp/w245/milky')
d = json.load(open('milky_draco.gltf', encoding='utf-8'))
bin_data = open(d['buffers'][0].get('uri', 'scene.bin'), 'rb').read()
jpg = open('milky_2k.jpg', 'rb').read()
assert len(bin_data) == d['buffers'][0]['byteLength']
d['buffers'] = [d['buffers'][0], {'byteLength': len(jpg)}]
bvid = len(d['bufferViews'])
d['bufferViews'].append({'buffer': 1, 'byteOffset': 0, 'byteLength': len(jpg)})
d['images'][0]['bufferView'] = bvid
d['images'][0].pop('uri', None)
d['buffers'][0].pop('uri', None)
js = json.dumps(d, ensure_ascii=False).encode('utf-8')
js += b' ' * ((4 - len(js) % 4) % 4)
blob = bin_data + jpg
blob += b'\0' * ((4 - len(blob) % 4) % 4)
total = 12 + 8 + len(js) + 8 + len(blob)
out = struct.pack('<4sII', b'glTF', 2, total)
out += struct.pack('<I4s', len(js), b'JSON') + js
out += struct.pack('<I4s', len(blob), b'BIN\x00') + blob
open('$OUT/milkyway.glb', 'wb').write(out)
print('milkyway.glb:', total, 'байт')"

echo "=== итог ==="
ls -la "$OUT" | awk 'NR>3{print $5, $9}'
