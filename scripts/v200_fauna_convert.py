#!/usr/bin/env python3
# v200: конвертация животных → GLB Draco + анализ анимаций
import json, os, subprocess, shutil, tempfile, struct

RAW = '/home/z/my-project/sf_raw'
OUT = '/home/z/my-project/public/models/fauna'
os.makedirs(OUT, exist_ok=True)

JOBS = [
    ('elk_x',  'elk_hq.glb',  2048),
    ('boar_x', 'boar_hq.glb', 1024),
    ('hare_x', 'hare_hq.glb', 1024),
]

for src_dir, out_name, maxtex in JOBS:
    src = os.path.join(RAW, src_dir)
    gltf_path = os.path.join(src, 'scene.gltf')
    if not os.path.exists(gltf_path):
        # glTF может лежать по другому имени
        cands = [f for f in os.listdir(src) if f.endswith('.gltf')]
        if not cands: print(f'[skip] {src_dir}'); continue
        gltf_path = os.path.join(src, cands[0])
    j = json.load(open(gltf_path))
    tmp = tempfile.mkdtemp(prefix='fa_')
    # текстуры
    texdir = os.path.join(src, 'textures')
    if os.path.isdir(texdir):
        from PIL import Image
        for fn in os.listdir(texdir):
            im = Image.open(os.path.join(texdir, fn)).convert('RGBA' if fn.endswith('.png') else 'RGB')
            if max(im.size) > maxtex:
                k = maxtex / max(im.size)
                im = im.resize((max(1, int(im.size[0]*k)), max(1, int(im.size[1]*k))), Image.LANCZOS)
            im.save(os.path.join(tmp, fn.replace('.jpeg','.png').replace('.jpg','.png')))
        for img in j.get('images', []):
            base = os.path.basename(img.get('uri',''))
            new = base.replace('.jpeg','.png').replace('.jpg','.png')
            if os.path.exists(os.path.join(tmp, new)): img['uri'] = new
    j2 = os.path.join(tmp, 'scene.gltf')
    json.dump(j, open(j2,'w'))
    binf = [f for f in os.listdir(src) if f.endswith('.bin')]
    if binf: shutil.copy(os.path.join(src, binf[0]), os.path.join(tmp, binf[0]))
    out_glb = os.path.join(OUT, out_name)
    GT = '/home/z/my-project/node_modules/.bin/gltf-transform'
    r = subprocess.run([GT, 'copy', j2, out_glb], capture_output=True, text=True)
    if r.returncode != 0:
        print(f'[ERR] {out_name}: {r.stderr[:200]}'); continue
    # анимации НЕ драконим, если есть скелет (skinning+draco=ок, но
    # безопаснее weld+dedup только) — проверим наличие skins
    has_skin = bool(j.get('skins'))
    if has_skin:
        r2 = subprocess.run([GT, 'join', out_glb, out_glb], capture_output=True, text=True)
        mode = 'skin (без draco)'
    else:
        r2 = subprocess.run([GT, 'draco', out_glb, out_glb], capture_output=True, text=True)
        mode = 'draco'
    # инфо
    d = open(out_glb,'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]
    jj = json.loads(d[20:20+jl])
    tris = sum(jj['accessors'][p['indices']]['count']//3
               for m in jj.get('meshes',[]) for p in m.get('primitives',[]) if isinstance(p.get('indices'), int))
    anims = [(a.get('name','?'), len(a.get('channels',[]))) for a in jj.get('animations',[])]
    print(f'[ok] {out_name}: {os.path.getsize(out_glb)//1024}КБ | {mode} | {tris:,} трис | {len(anims)} анимаций')
    if anims[:6]: print('     анимации:', [a[0] for a in anims[:8]])
