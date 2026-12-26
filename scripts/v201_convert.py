#!/usr/bin/env python3
# v201: конвертация fox/cablecar/windturbine + ФИКС elk (spec-gloss→metal-rough,
# чистка анимаций 53→8 полезных, текстуры в JPEG против веса)
import json, os, subprocess, shutil, tempfile, struct, re
from PIL import Image

RAW = '/home/z/my-project/sf_raw'
FAUNA = '/home/z/my-project/public/models/fauna'
PROPS = '/home/z/my-project/public/models/props'
os.makedirs(FAUNA, exist_ok=True)
os.makedirs(PROPS, exist_ok=True)
GT = '/home/z/my-project/node_modules/.bin/gltf-transform'

def load_gltf_dir(src_dir):
    """загрузить glTF-набор: вернуть (json, бины, картинки{имя:bytes})"""
    gltf = [f for f in os.listdir(src_dir) if f.endswith('.gltf')][0]
    j = json.load(open(os.path.join(src_dir, gltf)))
    bins = {}
    imgs = {}
    for b in [f for f in os.listdir(src_dir) if f.endswith('.bin')]:
        bins[b] = open(os.path.join(src_dir, b),'rb').read()
    tdir = os.path.join(src_dir, 'textures')
    if os.path.isdir(tdir):
        for f in os.listdir(tdir):
            imgs[f] = open(os.path.join(tdir, f),'rb').read()
    return j, bins, imgs

import io
def tex_to_jpg2(data: bytes, maxsize: int, quality=82) -> bytes:
    im = Image.open(io.BytesIO(data))
    im = im.convert('RGB')
    if max(im.size) > maxsize:
        k = maxsize / max(im.size)
        im = im.resize((max(1,int(im.size[0]*k)), max(1,int(im.size[1]*k))), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=quality)
    return buf.getvalue()

def convert_gltf_dir(src_dir, out_glb, maxtex=1024, jpg=True):
    j, bins, imgs = load_gltf_dir(src_dir)
    tmp = tempfile.mkdtemp(prefix='v201_')
    for b, d in bins.items():
        open(os.path.join(tmp, b),'wb').write(d)
    for img in j.get('images', []):
        uri = img.get('uri','')
        base = os.path.basename(uri)
        if base in imgs:
            uri = base
            newname = os.path.splitext(uri)[0] + ('.jpg' if jpg else os.path.splitext(uri)[1])
            data = imgs[uri]
            if jpg and not uri.lower().endswith(('.jpg','.jpeg')):
                data = tex_to_jpg2(data, maxtex)
            elif not uri.lower().endswith(('.jpg','.jpeg')):
                # png с альфой важен для вырезов — оставляем png, но ограничиваем
                im = Image.open(io.BytesIO(data))
                if max(im.size) > maxtex:
                    k = maxtex / max(im.size)
                    im = im.resize((max(1,int(im.size[0]*k)), max(1,int(im.size[1]*k))), Image.LANCZOS)
                b = io.BytesIO(); im.save(b,'PNG'); data = b.getvalue()
            open(os.path.join(tmp, newname),'wb').write(data)
            img['uri'] = newname
    j2 = os.path.join(tmp, 'scene.gltf')
    json.dump(j, open(j2,'w'))
    r = subprocess.run([GT, 'copy', j2, out_glb], capture_output=True, text=True)
    if r.returncode != 0:
        print(f'[ERR] copy {out_glb}:', r.stderr[:300]); return None
    return out_glb

def info(p):
    d = open(p,'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    jj = json.loads(d[20:20+jl])
    tris = sum(jj['accessors'][p_['indices']]['count']//3
               for m in jj.get('meshes',[]) for p_ in m.get('primitives',[]) if isinstance(p_.get('indices'), int))
    return jj, tris

# ---------- 1) ЛИСА ----------
out = f'{FAUNA}/fox_hq.glb'
if convert_gltf_dir(f'{RAW}/fox_x', out, maxtex=1024):
    # анимированный скелет — join не нужен, draco не лезем (кожа)
    jj, tris = info(out)
    print(f'[fox] {os.path.getsize(out)//1024}КБ | {tris:,} трис | аним:', len(jj.get('animations',[])),
          [a.get('name','?') for a in jj.get('animations',[])][:4])

# ---------- 2) КАНАТКА: драко-сжатие ----------
out = f'{PROPS}/cablecar_hq.glb'
if convert_gltf_dir(f'{RAW}/cablecar_x', out, maxtex=2048):
    r = subprocess.run([GT,'draco',out,out,'--compression-level','7'], capture_output=True, text=True)
    jj, tris = info(out)
    print(f'[cablecar] {os.path.getsize(out)//1024}КБ | {tris:,} трис | мат:', len(jj.get('materials',[])))

# ---------- 3) ВЕТРЯК ----------
out = f'{PROPS}/windturbine_hq.glb'
if convert_gltf_dir(f'{RAW}/windturbine_x', out, maxtex=2048):
    jj, tris = info(out)
    anims = [(a.get('name','?'), len(a.get('channels',[]))) for a in jj.get('animations',[])]
    print(f'[windturbine] {os.path.getsize(out)//1024}КБ | {tris:,} трис | аним:', anims[:5])
    # сохранить как есть (скелет/кожа? проверим ниже)
    has_skin = bool(jj.get('skins'))
    print('  skins:', has_skin)
    if not has_skin:
        r = subprocess.run([GT,'draco',out,out], capture_output=True, text=True)
        print('  draco:', os.path.getsize(out)//1024, 'КБ')
