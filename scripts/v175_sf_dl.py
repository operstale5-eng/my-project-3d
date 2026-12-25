#!/usr/bin/env python3
"""v175: скачивание моделей через Sketchfab download-API (токен юзера)
в ИСХОДНОМ качестве (glb, максимум текстур).
Usage: python3 v175_sf_dl.py <uid> <out.glb>"""
import json, os, re, subprocess, sys, time

UA = "Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36"
TOK = open('/tmp/sf_token').read().strip()

def curl_json(url, headers=None):
    h = ["-A", UA] + (headers or [])
    r = subprocess.run(["curl", "-s", "-m", "60", *h, url], capture_output=True, text=True)
    try: return json.loads(r.stdout)
    except Exception: return {"_raw": r.stdout[:200], "_err": r.stderr[:200]}

def download(uid, out):
    # 1) запросить ссылку (приоритет: glb — единый файл, потом gltf)
    h = ["-H", f"Authorization: Token {TOK}"]
    d = curl_json(f"https://api.sketchfab.com/v3/models/{uid}/download", h)
    url = ((d or {}).get("glb") or {}).get("url") or ((d or {}).get("gltf") or {}).get("url")
    if not url:
        # иногда нужен повтор (генерация архива)
        for _ in range(6):
            time.sleep(5)
            d = curl_json(f"https://api.sketchfab.com/v3/models/{uid}/download", h)
            url = ((d or {}).get("gltf") or {}).get("url")
            if url: break
    if not url:
        print(f"FAIL {uid}: нет gltf-ссылки: {json.dumps(d)[:200]}")
        return False
    # 2) скачать
    for a in range(3):
        r = subprocess.run(["curl", "-s", "-L", "-m", "900", "-A", UA, url, "-o", out],
                           capture_output=True)
        if os.path.exists(out) and os.path.getsize(out) > 1000:
            with open(out, 'rb') as f:
                if f.read(4) == b'glTF':
                    print(f"OK {uid} → {out} {os.path.getsize(out)/1e6:.1f}МБ")
                    return True
        time.sleep(3)
    print(f"FAIL {uid}: скачалось не glTF")
    return False

if __name__ == "__main__":
    ok = download(sys.argv[1], sys.argv[2])
    sys.exit(0 if ok else 1)
