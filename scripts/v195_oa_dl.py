#!/usr/bin/env python3
"""v195: скачать GLB из Objaverse (без токена) по uid.
Путь: https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/{uid[:2]}/{uid}.glb"""
import json, struct, subprocess, sys, os, time

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0'

def tri_count(path):
    """кол-во треугольников GLB (без полного парсинга)"""
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        return -1
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    meshes = j.get('meshes', [])
    accessors = j.get('accessors', [])
    total = 0
    for m in meshes:
        for pr in m.get('primitives', []):
            idx = pr.get('indices')
            if idx is not None and idx < len(accessors):
                total += accessors[idx].get('count', 0) // 3
            elif 'POSITION' in pr.get('attributes', {}):
                p = accessors[pr['attributes']['POSITION']].get('count', 0)
                total += p // 3
    return total

def download(uid, out, path=None):
    # путь: из object-paths.json.gz (glbs/000-XXX/uid.glb) или напрямую
    if path:
        url = f"https://huggingface.co/datasets/allenai/objaverse/resolve/main/{path}/{uid}.glb"
    else:
        url = f"https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/{uid[:2]}/{uid}.glb"
    for a in range(3):
        subprocess.run(['curl', '-s', '-L', '--max-time', '600', '-A', UA, url, '-o', out],
                       capture_output=True)
        if os.path.exists(out) and os.path.getsize(out) > 5000:
            with open(out, 'rb') as f:
                if f.read(4) == b'glTF':
                    tris = tri_count(out)
                    print(f"OK {uid} → {out} {os.path.getsize(out)/1e6:.1f}МБ, ~{tris} трис")
                    return True
        print(f"попытка {a+1}: {os.path.getsize(out) if os.path.exists(out) else 0} байт, retry...")
        time.sleep(3)
    return False

if __name__ == '__main__':
    ok = download(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
    sys.exit(0 if ok else 1)
