#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""upload_release_v225.py — релиз v225 на GitHub (my-project-3d).
Тег v225 уже существует (создан пушем) — релиж привяжется к нему.
Идемпотентен: повторный запуск заменит ассет с тем же именем.
Токен берётся из .ghtokenc (git-ignored)."""
import json, os, urllib.request, urllib.error

REPO = "my-project-3d"
OWNER = "operstale5-eng"
TAG = "v225"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v225 «КОЛЬЦО — КРУГЛАЯ ВЫСОТКА»"
ASSET_NAME = "StalnoyRevers-win_x64_v225.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64_v225.zip"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

BODY = "\n".join([
  "V225 «КОЛЬЦО» — круглая высотка + возвраты звуков:",
  "- ВЫСОТКА: «Долгострой» (30 эт., прямоугольный) → «КОЛЬЦО»: круглая 22-этажная башня Ø15 м в стиле бруталистских круглых панелек (по скрину юзера). Внутри — ЛЕСТНИЦА двойным зигзагом (21 подъём + выход на крышу) и КОМНАТЫ на каждом этаже (радиальные перегородки, чередующиеся проёмы). Подъёмник [F] 1/8/15/КРЫША, кран-люлька [F] 89 м, лут-градиент по этажам (наверху — military).",
  "- ЗВУКИ: flashbang 4.0 с (вернули как было), metal_hit — старый v221 (0.72 с), гром — 8 с как в v219–v220.",
  "",
  "Зип: neutralino 6.11.0 + resources.neu 353 МБ (код v225 + все модели).",
  ])

TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

H = {
    "Authorization": "Bearer " + TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "stalnoy-revers-release-uploader/1.0",
}

def call(method, url, data=None, ctype="application/json", timeout=1800):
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
                   {"tag_name": TAG, "name": RELEASE_NAME, "body": BODY, "draft": False, "prerelease": False})
    print("create:", st, rel.get("id"))
else:
    st2, rel = call("PATCH", f"{API}/repos/{OWNER}/{REPO}/releases/{rel['id']}",
                    {"name": RELEASE_NAME, "body": BODY})
    print("patch:", st2, rel.get("id"))
RID = rel["id"]
print("release id:", RID, rel.get("html_url"))

for a in rel.get("assets", []):
    if a["name"] == ASSET_NAME:
        st3, _ = call("DELETE", f"{API}/repos/{OWNER}/{REPO}/releases/assets/{a['id']}")
        print("del old asset:", st3)

data = open(ZIP_PATH, "rb").read()
st4, up = call("POST",
    f"{UPLOADS}/repos/{OWNER}/{REPO}/releases/{RID}/assets?name={ASSET_NAME}",
    data, ctype="application/zip")
print("upload:", st4, up.get("browser_download_url", up))
print("size:", os.path.getsize(ZIP_PATH) // (1024 * 1024), "МБ")
