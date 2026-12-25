#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""upload_release_v227.py — релиз v227 + предупреждение в body v225
(зип v225 собирался до чистки: внутри были 14 удалённых звуков v223).
Токен из .ghtokenc (git-ignored). Идемпотентен."""
import json, os, urllib.request, urllib.error

REPO = "my-project-3d"
OWNER = "operstale5-eng"
TAG = "v227"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v227 «КОЛЬЦО: ФАСАД-2 + ЧИСТКА ЗВУКА»"
ASSET_NAME = "StalnoyRevers-win_x64_v227.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64_v227.zip"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

BODY = "\n".join([
  "V227 — работа над ошибками + фасад башни:",
  "- ФАСАД «КОЛЬЦА» v227: панельная текстура 512px — 4 тона тёплого бетона, русты-стыки панелей, рифлёные этажные пояска, подоконные полки; окна трёх типов (остекление с блеском неба / глухая закладная / заколоченная досками крест-накрест).",
  "- БАЛКОНЫ-ЛЕНТЫ: непрерывные кольцевые балконы на каждом 3-м этаже (плита + решётка-перила 3 прутка + поручень + фартук), юг на нижних — без балконов (вход/витраж).",
  "- ВХОД-ВИТРАЖ: тёплое остекление (светится изнутри), средник, крыльцо-ступени, козырёк на стойках, вывеска «ЖИЛОЙ КОМПЛЕКС «КОЛЬЦО»».",
  "- ЧИСТКА ЗВУКА: 37 сэмплов. ПРЕДУПРЕЖДЕНИЕ: зип v225 собирался ДО чистки и содержал 14 удалённых в v223 звуков (engine_start, crash, win и др.) — этот релиз исправляет; pistol_shot 1.8 с (возврат v226).",
  "",
  "Зип: neutralino 6.11.0 + resources.neu 353 МБ (asar: ровно 37 .ogg, 0 удалённых).",
  ])

V225_WARNING = (
  "⚠️ ОБНОВЛЕНИЕ (v227): этот зип собирался ДО чистки звуков и содержал 14 "
  "удалённых в v223 сэмплов (engine_start/crash/win/hum и др.). Используйте "
  "релиз v227 — там 37 корректных сэмплов и новый фасад башни."
)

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

# 1) v225: добавить предупреждение в начало body
st, rels = call("GET", f"{API}/repos/{OWNER}/{REPO}/releases?per_page=100")
rel225 = next((r for r in rels if r.get("tag_name") == "v225"), None) if isinstance(rels, list) else None
if rel225 and "ОБНОВЛЕНИЕ (v227)" not in (rel225.get("body") or ""):
    new_body = V225_WARNING + "\n\n---\n\n" + (rel225.get("body") or "")
    st2, _ = call("PATCH", f"{API}/repos/{OWNER}/{REPO}/releases/{rel225['id']}", {"body": new_body})
    print("v225 warning:", st2)

# 2) v227: создать/обновить релиз
rel = next((r for r in rels if r.get("tag_name") == TAG), None)
if rel is None:
    st, rel = call("POST", f"{API}/repos/{OWNER}/{REPO}/releases",
                   {"tag_name": TAG, "name": RELEASE_NAME, "body": BODY, "draft": False, "prerelease": False, "target_commitish": "main"})
    print("create:", st, rel.get("id"))
else:
    st2, rel = call("PATCH", f"{API}/repos/{OWNER}/{REPO}/releases/{rel['id']}", {"name": RELEASE_NAME, "body": BODY})
    print("patch:", st2, rel.get("id"))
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
