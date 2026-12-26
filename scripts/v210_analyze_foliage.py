#!/usr/bin/env python3
# v210: количественный приговор «бумажным» кронам.
# Для каждого GLB: по мешам — трис/верты, bbox, СВД-плоскостность листьев
# (3-е сингулярное число ≈ 0 → геометрия ЛЕЖИТ В ОДНОЙ ПЛОСКОСТИ = бумага),
# покрытие UV-атласа и размер текстуры.
import json, struct, os, sys
import numpy as np

def parse(path):
    d = open(path,'rb').read()
    jlen = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20+jlen])
    base = 20+jlen
    def acc(bv):
        return d[base+bv['byteOffset']:base+bv['byteOffset']+bv['byteLength']]
    res = {'file': os.path.basename(path), 'size': len(d), 'meshes': []}
    for node in j.get('nodes', []):
        if 'mesh' not in node: continue
        m = j['meshes'][node['mesh']]
        for pi, prim in enumerate(m['primitives']):
            attrs = prim.get('attributes', {})
            pos = np.frombuffer(acc(j['bufferViews'][attrs['POSITION']['bufferView']]), np.float32).reshape(-1,3)
            idx = np.frombuffer(acc(j['bufferViews'][prim['indices']['bufferView']]), np.uint32)
            uv = None
            if 'TEXCOORD_0' in attrs:
                uv = np.frombuffer(acc(j['bufferViews'][attrs['TEXCOORD_0']['bufferView']]), np.float32).reshape(-1,2)
            matname = ''
            texres = 0
            alpha = ''
            if 'material' in prim:
                mt = j['materials'][prim['material']]
                matname = mt.get('name','')
                alpha = mt.get('alphaMode','OP')
                bct = mt.get('pbrMetallicRoughness',{}).get('baseColorTexture',{})
                if 'index' in bct:
                    t = j['textures'][bct['index']]
                    if 'source' in t:
                        img = j['images'][t['source']]
                        if 'bufferView' in img:
                            raw = acc(j['bufferViews'][img['bufferView']])
                            # PNG: IHDR w/h по смещению 16/20
                            if raw[:8]==b'\x89PNG\r\n\x1a\n':
                                texres = struct.unpack('>II', raw[16:24])
                            elif raw[:3]==b'\xff\xd8\xff':  # jpeg — размеры не парсим, поставим по весу
                                texres = (0, int(len(raw)/3))  # эвристика
            res['meshes'].append(dict(name=m.get('name','?'), mat=matname, alpha=alpha,
                                      tris=len(idx)//3, verts=len(pos),
                                      bbox=(pos.min(0).round(2), pos.max(0).round(2)),
                                      uv=uv, pos=pos, idx=idx, tex=texres))
    return res

def planarity(m):
    """СВД по вершинам ЛИСТВЕННОГО меша: sigma3/sigma1 → 0 = все точки в одной плоскости."""
    p = m['pos']
    leaf = 'leaf' in (m['name']+m['mat']).lower() or 'leaves' in (m['name']+m['mat']).lower() or 'лист' in m['mat'].lower()
    c = p - p.mean(0)
    s = np.linalg.svd(c, compute_uv=False)
    r = float(s[2]/max(s[0],1e-9))
    # и по отдельным треугольникам: доля «острых» трис (деградированных в отрезок)
    tr = m['idx'].reshape(-1,3)
    a,b,c3 = p[tr[:,0]], p[tr[:,1]], p[tr[:,2]]
    e1 = b-a; e2 = c3-a
    n = np.cross(e1,e2); ln = np.linalg.norm(n,axis=1)
    deg = float((ln < 1e-6).mean())
    return leaf, r, deg, float((ln>1e-6).mean() and np.median(np.linalg.norm(e1,axis=1)))

def uv_atlas(uv, idx):
    if uv is None: return 0.0
    used = uv[np.unique(idx)]
    if len(used)==0: return 0.0
    w = used.max(0)-used.min(0)
    return float(min(w[0],1)*min(w[1],1))

if __name__=='__main__':
    cands = [
        ('public/models/nature/birch_lod2.glb', 'birch_lod2 (МАССА сейчас)'),
        ('public/models/nature/birch3_sf.glb', 'birch3_sf (Sketchfab-скан)'),
        ('public/models/nature/birch_scan.glb', 'birch_scan (скан)'),
        ('public/models/nature/birch_scan_lod.glb', 'birch_scan_lod'),
        ('public/models/nature/pine_lod2.glb', 'pine_lod2 (масса, контроль)'),
    ]
    for path, title in cands:
        if not os.path.exists(path):
            print(f'{title}: НЕТ ФАЙЛА'); continue
        r = parse(path)
        print(f"\n=== {title} — {r['size']//1024} КБ")
        for m in r['meshes']:
            leaf, pl, deg, med = planarity(m)
            tag = 'ЛИСТЬЯ' if leaf else ''
            pl_str = f'плоскостность={pl:.4f}' + (' !!! БУМАГА' if pl<0.02 else '')
            print(f"  {m['name'][:28]:28} {m['tris']:6}t tex={m['tex']} alpha={m['alpha']:5} {pl_str} deg={deg:.3f}")
