#!/usr/bin/env python3
"""v230: релиз — сразу published (draft=False), чтобы прерывание
не оставило черновик как в v229."""
import json, os, urllib.request
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
API = "https://api.github.com/repos/operstale5-eng/my-project-3d"
UP = "https://uploads.github.com/repos/operstale5-eng/my-project-3d"
ZIP = "/home/z/my-project/download/StalnoyRevers-win_x64_v230.zip"
BODY = "\n".join([
 "V230 «28 ПРЕДМЕТОВ + ЗАПОЛЯРЬЕ»:",
 "- 28 предметов из каталога v229 (без Volcanic Axe и Jerry Cans Model Free): 14 GLB-оригиналов (HF-Objaverse) + 14 точных процедурных копий (токен Sketchfab не восстановить — метод «КОЛЬЦО» v225).",
 "- Карта: +4 северные шхеры (КОРШУН/СЕЛЬДЬ/ПРИБОЙ/ДВУХГОРБАЯ) + узкоколейка-дуга 1543 м к Маяку с эстакадой 85 м (0 воды вне моста — трасса промерена шагом 6 м).",
 "- Каталог прослушивания v230: 28 плееров Pixabay вшиты в HTML (Pixabay недоступен юзеру по стране).",
 "Проверка: pistol 0.40с, 37 ogg, 14 GLB предметов, tsc 0.",
])
def call(method, url, data=None, ctype="application/json", timeout=2400):
    body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
    req = urllib.request.Request(url, data=body, method=method)
    for k, v in {"Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "rel230/1.0",
                 "Content-Type": ctype}.items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else {}
        except Exception: return e.code, {}
# релиз существует? (idempotent)
st, rels = call("GET", API + "/releases?per_page=100")
rel = next((r for r in rels if r.get("tag_name") == "v230"), None) if isinstance(rels, list) else None
if rel is None:
    st, rel = call("POST", API + "/releases", {"tag_name": "v230", "name": "СТАЛЬНОЙ РЕВЕРС v230 «28 ПРЕДМЕТОВ + ЗАПОЛЯРЬЕ»",
                  "body": BODY, "draft": False, "prerelease": False, "target_commitish": "main"})
    print("create:", st, rel.get("id"))
else:
    st, rel = call("PATCH", API + f"/releases/{rel['id']}", {"name": "СТАЛЬНОЙ РЕВЕРС v230 «28 ПРЕДМЕТОВ + ЗАПОЛЯРЬЕ»", "body": BODY, "draft": False})
    print("patch:", st, rel.get("id"))
print("release:", rel.get("html_url"), "| draft:", rel.get("draft"))
for a in rel.get("assets", []):
    if a["name"] == "StalnoyRevers-win_x64_v230.zip":
        st3, _ = call("DELETE", API + f"/releases/assets/{a['id']}")
        print("del old:", st3)
data = open(ZIP, "rb").read()
st4, up = call("POST", UP + f"/releases/{rel['id']}/assets?name=StalnoyRevers-win_x64_v230.zip", data, ctype="application/zip")
print("upload:", st4, up.get("browser_download_url", up))
print("size:", os.path.getsize(ZIP) // 1048576, "МБ")
