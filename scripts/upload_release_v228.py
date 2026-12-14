#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""upload_release_v228.py — релиз v228 (зип уже собран и asar-проверен)."""
import json, os, urllib.request, urllib.error

REPO = "my-project-3d"
OWNER = "operstale5-eng"
TAG = "v228"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v228 «ПОЛЫ БЕЗ ЩЕЛЕЙ + ЧИСТКА КУЧИ»"
ASSET_NAME = "StalnoyRevers-win_x64_v228.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64_v228.zip"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

BODY = "\n".join([
  "V228 — работа над ошибками по репорту:",
  "- **БАШНЯ «КОЛЬЦО» — ПОЛЫ/ПОТОЛКИ**: сплошное перекрытие на каждом этаже 2..22 (31 плита от стены до стены) вместо 5 узких полос с щелями 0.44-3.37 м и кольцевым зазором 1.2 м у стен. Потолок этажа = пол следующего. 22-й этаж получил пол (раньше был провал под крышей). Единственный проём — лестничная клетка. Численный пруф: 1076/1076 точек пола заполнено, 0 щелей вне проёма.",
  "- **УДАЛЕНА «КУЧА МАШИН»** (скрин 1): GLB-скан wreck_pair_stack («Destroyed Cars» с Sketchfab) внутри содержал целую свалку 10-20 корпусов — как одна «развалина» выглядел гигантской кучей у деревень. Удалён из набора (осталось 4 честных скана: обгорелая/ржавый хэтч/плоская/смятая).",
  "- **ЗВУК — точно всё в порядке**: 37 сэмплов; ffprobe-проверка всех (0 битых); 0 из 14 удалённых v223; 0 сирот (все файлы в рантайм-карте); 14 событий на честном синтез-фоллбэке (архитектура как до v216).",
  "",
  "Зип: neutralino 6.11.0, resources.neu 285 МБ (asar-проверка: ровно 37 .ogg, 0 pair_stack, 0 удалённых звуков).",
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
