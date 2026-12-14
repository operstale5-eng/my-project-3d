#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""upload_release_v228.py — релиз v228 (зип уже собран и asar-проверен)."""
import json, os, urllib.request, urllib.error

REPO = "my-project-3d"
OWNER = "operstale5-eng"
TAG = "v229"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v229 «КАТАЛОГ ВЫБОРА + СЕКУНДЫ»"
ASSET_NAME = "StalnoyRevers-win_x64_v229.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64_v229.zip"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

BODY = "\\n".join([
  "V229 — выбор за тобой:",
  "- **pistol_shot 0.4с ВОЗВРАЩЁН**: v226.1 по ошибке перезалил старый 1.8с; теперь версия v224 (0.40с), выбранная в каталоге «сжать некоторые». Все пистолеты (П-92, ВОРОН, МК-23, Г-17, П-250, КОЛЬТ) стреляют им.",
  "- **Каталог выбора** (download/v229_каталог_выбора.html): 30 моделей новых предметов с превью и ссылками Sketchfab; 13 удалённых в v223 звуков с inline-плеерами; 16 событий на синтезе с внешними ссылками; 5 вариантов расширения карты с ценой каждого. Жду решения — что брать в v230.",
  "",
  "Зип: neutralino 6.11.0, resources.neu 285 МБ. Проверка: pistol_shot 0.40с/7108б, 37 ogg, 0 pair_stack, 0 удалённых v223.",
  ])

TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
H = {
    "Authorization": "Bearer " + TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "stalnoy-revers-release-uploader/1.0",
}

def call(method, url, data=None, ctype="application/json", timeout=2400):
    body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
    req = urllib.request.Request(url, data=body, method=method)
    for k, v in H.items(): req.add_header(k, v)
    if body is not None: req.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else {}
        except Exception: return e.code, {"raw": raw[:300]}

st, rels = call("GET", f"{API}/repos/{OWNER}/{REPO}/releases?per_page=100")
rel = next((r for r in rels if r.get("tag_name") == TAG), None) if isinstance(rels, list) else None
if rel is None:
    st, rel = call("POST", f"{API}/repos/{OWNER}/{REPO}/releases",
                   {"tag_name": TAG, "name": RELEASE_NAME, "body": BODY, "draft": False, "prerelease": False, "target_commitish": "main"})
    print("create:", st, rel.get("id"))
else:
    st, rel = call("PATCH", f"{API}/repos/{OWNER}/{REPO}/releases/{rel['id']}", {"name": RELEASE_NAME, "body": BODY})
    print("patch:", st, rel.get("id"))
RID = rel["id"]
print("release:", rel.get("html_url"))
for a in rel.get("assets", []):
    if a["name"] == ASSET_NAME:
        st3, _ = call("DELETE", f"{API}/repos/{OWNER}/{REPO}/releases/assets/{a['id']}")
        print("del old asset:", st3)
data = open(ZIP_PATH, "rb").read()
st4, up = call("POST", f"{UPLOADS}/repos/{OWNER}/{REPO}/releases/{RID}/assets?name={ASSET_NAME}", data, ctype="application/zip")
print("upload:", st4, up.get("browser_download_url", up))
print("size:", os.path.getsize(ZIP_PATH) // (1024 * 1024), "МБ")
