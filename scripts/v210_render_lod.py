#!/usr/bin/env python3
# v210: рендер-инспекция LOD-деревьев — что именно видит юзер («бумажные» кроны).
# Рисуем birch_lod2 / pine_lod2 / bush_lod3 изолированно на нейтральном фоне,
# 4 ракурса на модель, без постэффектов — приговор по геометрии и UV.
import sys, json, struct, os
import numpy as np
from PIL import Image

def glb_meshes(path):
    d = open(path,'rb').read()
    jlen = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20+jlen])
    bin_start = 20+jlen
    def acc(bv):
        return d[bin_start+bv['byteOffset']:bin_start+bv['byteOffset']+bv['byteLength']]
    out = []
    for node in j.get('nodes',[]):
        if 'mesh' not in node: continue
        mesh = j['meshes'][node['mesh']]
        prim = mesh['primitives'][0]
        attrs = prim.get('attributes',{})
        pos_bv = j['bufferViews'][attrs['POSITION']['bufferView']]
        pos = np.frombuffer(acc(pos_bv), dtype=np.float32).reshape(-1,3)
        idx_bv = j['bufferViews'][prim['indices']['bufferView']]
        idx = np.frombuffer(acc(idx_bv), dtype=np.uint32)
        tex = None
        if 'TEXCOORD_0' in attrs:
            uv_bv = j['bufferViews'][attrs['TEXCOORD_0']['bufferView']]
            tex = np.frombuffer(acc(uv_bv), dtype=np.float32).reshape(-1,2)
        # текстура материала (первая image)
        matname = ''
        img = None
        if 'material' in prim:
            m = j['materials'][prim['material']]
            matname = m.get('name','')
            texs = m.get('pbrMetallicRoughness',{}).get('baseColorTexture',{})
            if 'index' in texs:
                t = j['textures'][texs['index']]
                if 'source' in t:
                    ibv = j['bufferViews'][j['images'][t['source']]['bufferView']]
                    raw = acc(ibv)
                    ext = j['images'][t['source']].get('mimeType','image/png')
                    p = f'/tmp/render/tex_{os.path.basename(path)}_{t["source"]}.{"png" if "png" in ext else "jpg"}'
                    open(p,'wb').write(raw)
                    try: img = Image.open(p).convert('RGB')
                    except Exception: img = None
        out.append(dict(name=mesh.get('name','?'), mat=matname, pos=pos, idx=idx, uv=tex, img=img))
    return out

def render_view(meshes, yaw, size=260, dist_factor=1.0):
    """Software raster: вращаем по yaw, ортокамера, z-буфер, текстура по бар. центру."""
    W = H = size
    zbuf = np.full((H, W), 1e9, np.float32)
    color = np.zeros((H, W, 3), np.uint8)
    c = np.cos(yaw); s = np.sin(yaw)
    R = np.array([[c,0,s],[0,1,0],[-s,0,c]], np.float32)  # поворот вокруг Y
    allpts = np.vstack([m['pos'] for m in meshes])
    mn, mx = allpts.min(0), allpts.max(0)
    ctr = (mn+mx)/2
    scale = 1.0/max(mx-mn+[1e-6,1e-6,1e-6]) * 0.86
    depth = (mx-mn).max()*2.2*dist_factor
    for m in meshes:
        p = (m['pos']-ctr) @ R.T * scale
        # проекция: x->экран, z->вглубь
        tri = m['idx'].reshape(-1,3)
        a = p[tri[:,0]]; b = p[tri[:,1]]; cc = p[tri[:,2]]
        e1 = b-a; e2 = cc-a
        n = np.cross(e1, e2)
        facing = n[:,1] > 0  # к камере (камера смотрит в -z от +z)
        tri = tri[facing]
        if m['img'] is not None and m['uv'] is not None:
            uv = m['uv']
            ti = np.array(m['img'], np.uint8)
            th, tw = ti.shape[:2]
            def tint(vidx):
                u = np.clip(uv[vidx][:,0],0,1); v = np.clip(1-uv[vidx][:,1],0,1)
                return ti[(v*th).astype(int)[:-1] if False else (v*th).astype(int), (u*tw).astype(int)]
        for k in range(len(tri)):
            A,B,C = p[tri[k,0]], p[tri[k,1]], p[tri[k,2]]
            xs = np.array([A[0],B[0],C[0]]); ys = np.array([A[2],B[2],C[2]])+depth/2; zs = np.array([A[1],B[1],C[1]])
            x0 = int(max(0, np.floor(min(xs)*W/2+W/2))); x1 = int(min(W-1, np.ceil(max(xs)*W/2+W/2)))
            y0 = int(max(0, np.floor((min(ys)/ (depth/1.2)) * H/2 + H/2))); y1 = int(min(H-1, np.ceil((max(ys)/(depth/1.2)) * H/2 + H/2)))
            if x1<=x0 or y1<=y0: continue
            gx = np.arange(x0,x1+1); gy = np.arange(y0,y1+1)
            X = gx[None,:]*(2/W)-1; Y = gy[None,:]*(2/(H))*(depth/1.2)-depth/2*0  # placeholder
            # барицентрически
            den = (B[2]-A[2])*(C[2]-A[2]) - (C[0]-A[0])*(B[2]-A[2]) + 0
            # проще: через cross-product тест в screen-space
            px = X; py = Y*1.0
            Ax,Ay = A[0], A[2]+depth/2; Bx,By = B[0], B[2]+depth/2; Cx,Cy = C[0], C[2]+depth/2
            d = (By-Ay)*(Cx-Ax)-(Cy-Ay)*(Cx-Ax)*0 - ((Cy-Ay)*(Bx-Ax) - (By-Ay)*(Cx-Ax))
            d = (By-Ay)*(Cx-Ax)-(Cy-Ay)*(Bx-Ax)
            if abs(d) < 1e-9: continue
            w1 = ((py-Ay)*(Cx-Ax)-(Cy-Ay)*(px-Ax))/d
            w2 = ((Cy-Ay)*(px-Ax)-(py-Ay)*(Cx-Ax))/d  # не так
            w1 = ((py-Ay)*(Cx-Ax)-(Cy-Ay)*(px-Ax))/d
            w2 = ((py-Ay)*(Bx-Ax)-(By-Ay)*(px-Ax))/d*-1
            w3 = 1-w1-w2
            inside = (w1>=-1e-4)&(w2>=-1e-4)&(w3>=-1e-4)
            if not inside.any(): continue
            z = A[1]*w1 + B[1]*w2 + C[1]*w3
            # высота на экране: y-вверх = модель y
            scr_y = (gy[None,:]*1.0)
            # y-пикселя: model y от -0.5..0.5 → экран
            ey = (A[1]*w1+B[1]*w2+C[1]*w3)
            ymin = -(mn[1]-ctr[1])*scale; yspan = (mx[1]-mn[1])*scale
            if yspan < 1e-6: continue
            py_up = (1 - ((ey - ymin)/yspan))*H
            rows = np.clip(py_up.astype(int), 0, H-1)
            for xi in range(x0, x1+1):
                col = inside[:, xi-x0]
                if not col.any(): continue
                zz = z[:, xi-x0]
                yy = rows[:, xi-x0]
                for r in range(len(zz)):
                    if col[r] and zz[r] < zbuf[yy[r], xi]:
                        zbuf[yy[r], xi] = zz[r]
                        # цвет: по UV или flat
                        color[yy[r], xi] = (120, 180, 90) if 'leaves' in m['mat'].lower() or 'leaf' in m['name'].lower() else (160, 120, 90)
    return color

def contact(models, out):
    cols = []
    for key, path in models:
        try: ms = glb_meshes(path)
        except Exception as e:
            print(key, 'ERR', e); continue
        row = []
        for yaw in (0.6, 2.2, 3.8, 5.4):
            img = render_view(ms, yaw)
            row.append(Image.fromarray(img))
        info = f"{key}: meshes={len(ms)} " + ' '.join(f"[{m['name']}:{len(m['idx'])//3}t]" for m in ms)
        print(info)
        cols.append(row)
    W = 4*260; H = 260*len(cols)+40*len(cols)
    sheet = Image.new('RGB', (W, H), (245,245,245))
    y = 0
    for row in cols:
        for i, im in enumerate(row):
            sheet.paste(im.resize((260,260)), (i*260, y))
        y += 260+40
    sheet.save(out)
    print('saved', out, os.path.getsize(out))

if __name__ == '__main__':
    contact([
        ('birch_lod2', 'public/models/nature/birch_lod2.glb'),
        ('pine_lod2',  'public/models/nature/pine_lod2.glb'),
        ('bush_lod3',   'public/models/nature/bush_lod3.glb'),
    ], '/tmp/render/v210_lod_sheet.png')
