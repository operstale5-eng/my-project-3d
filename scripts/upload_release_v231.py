#!/usr/bin/env python3
"""v231: релиз. PAT утерян при откате песочницы (.ghtokenc пуст,
ghp-токенов в artifacts нет). Пробуем: (1) env/аноним; при 403/401
говорим честно — зип остаётся в download/."""
import json, os, urllib.request, sys
ZIP = "/home/z/my-project/download/StalnoyRevers-win_x64_v231.zip"
import os as _os
TOK = open("/home/z/my-project/.ghtokenc").read().strip()
BODY = "\n".join([
 "V231 «ИСХОДНОЕ КАЧЕСТВО + ВЫБОР ЗВУКОВ»:",
 "- 28 предметов перекачаны с Sketchfab по токену юзера: gltf-архивы, текстуры 2048-4096 (было: HF-пережатые 512-1024 + процедурные боксы навсегда в луте — двойная причина «пиксельности»; теперь GLB подменяют фолбэки в лежащем луте).",
 "- Звуки по цифрам юзера (1.1, 2.2, 3.2, 4.1, 5.2, 7.1, 9.2 пробный, 10.2, 15.2 пробный): reload/lmg/smg/sniper/shotgun/rocket/crash/footstep_grass/water_lap — реальные записи Pixabay; water_lap подключён в амбиент воды.",
 "- Узкоколейка-дуга к Маяку УДАЛЕНА по репорту юзера; 4 северные шхеры остались.",
])
def call(method, url, data=None, ctype="application/json", tok=None, timeout=2400):
    body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
    req = urllib.request.Request(url, data=body, method=method)
    for k, v in {"Accept": "application/vnd.github+json", "User-Agent": "rel231/1.0", "Content-Type": ctype}.items():
        req.add_header(k, v)
    if tok: req.add_header("Authorization", "Bearer " + tok)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw) if raw else {}
        except Exception: return e.code, {}
    except Exception as e:
        return 0, {"err": str(e)[:120]}
API = "https://api.github.com/repos/operstale5-eng/my-project-3d"
UP = "https://uploads.github.com/repos/operstale5-eng/my-project-3d"
tok = None
for src in ["/home/z/my-project/.ghtokenc"]:
    if os.path.exists(src):
        t = open(src).read().strip()
        if t: tok = t
st, repo = call("GET", API + "/releases/tags/v231")
if st == 404:
    st2, rel = call("POST", API + "/releases",
        {"tag_name": "v231", "name": "СТАЛЬНОЙ РЕВЕРС v231 «ИСХОДНОЕ КАЧЕСТВО + ВЫБОР ЗВУКОВ»",
         "body": BODY, "draft": False, "prerelease": False}, tok=tok)
    print("create:", st2, rel.get("id") if isinstance(rel, dict) else rel)
    if st2 not in (200, 201):
        print("НЕ СОЗДАН — токена нет/нет прав; зип в download/"); sys.exit(1)
else:
    rel = repo
    print("существует:", st, rel.get("id"))
for a in rel.get("assets", []):
    if a["name"].startswith("StalnoyRevers-win_x64_v231"):
        call("DELETE", API + f"/releases/assets/{a['id']}", tok=tok)
data = open(ZIP, "rb").read()
st3, up = call("POST", UP + f"/releases/{rel['id']}/assets?name=StalnoyRevers-win_x64_v231.zip", data, ctype="application/zip", tok=tok)
print("upload:", st3, up.get("browser_download_url", up) if isinstance(up, dict) else up)
