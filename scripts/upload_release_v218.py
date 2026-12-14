#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
upload_release_v218.py — заливка StalnoyRevers-win_x64_v218.zip в GitHub Releases
(repo operstale5-eng/my-project-3d, тег v218). Идемпотентен: повторный запуск
заменит ассет с тем же именем. Токен не печатается и не сохраняется.
Запуск: GITHUB_TOKEN=<PAT> python3 scripts/upload_release_v218.py
       или: python3 scripts/upload_release_v218.py <PAT>
"""
import json
import os
import sys
import urllib.error
import urllib.request

REPO = "my-project-3d"
OWNER = "operstale5-eng"
TAG = "v218"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v218 «ШЕСТЬ ФИКСОВ: САМОЛЁТ, КАНАТКА, ЗВУКИ, ОБГОРЕЛЫЕ МАШИНЫ, ОКНА» — ДЕСКТОП (Windows)"
ASSET_NAME = "StalnoyRevers-win_x64_v218.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64_v218.zip"
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

BODY = "\n".join([
    "ШЕСТЬ ФИКСОВ v218:",
    "- САМОЛЁТ: у АН-2-конверта вывернутые нормали 8 главных поверхностей инвертированы (объём<0 → разворот треугольников); ВЫРЕЗ ОТСЕКА v197 удалён (срезал нос самолёта); рампа — узкий проём у кормы вместо среза 2/3 обшивки. Обшивка цельная, DoubleSide.",
    "- КАНАТКА: k=cabDrop/height — кабины ПОД тросами (было 6.8 м над канатом).",
    "- ЗВУКИ: 26 сэмплов починено (обрезка тишины 0.2-0.5 с, loudnorm тихих, кэп длинных).",
    "- ФОНОВЫЕ МАШИНЫ: обгорелые 45% (капот сорван, колесо спущено, резина сгорела) и битые (вмятина) с креном на обочине.",
    "- ОКНА: opacity 0.3 + depthWrite=false — сквозь стекло видны комнаты с мебелью.",
    "- ВЕТРЯКИ: HQ на всех 5 башнях, старые процедурные скрыты (фоллбэк при ошибке).",
    "",
    "Файлы зипа: neutralino-win_x64.exe + neutralino-linux_x64 + neutralino.js + resources.neu (330М: игра/модели/звуки).",
])

TOKEN = (os.environ.get("GITHUB_TOKEN") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
if not TOKEN:
    sys.exit("Ошибка: задай токен: GITHUB_TOKEN=<PAT> python3 scripts/upload_release_v218.py")

H = {
    "Authorization": "Bearer " + TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "stalnoy-revers-release-uploader/1.0",
}


def call(method, url, data=None, ctype="application/json", timeout=1800):
    body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
    req = urllib.request.Request(url, data=body, method=method)
    for k, v in H.items():
        req.add_header(k, v)
    if body is not None:
        req.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            payload = json.loads(raw)
        except Exception:
            payload = {"raw": raw[:400].decode("utf-8", "replace")}
        return e.code, payload


def main():
    full = f"{OWNER}/{REPO}"
    st, me = call("GET", API + "/user")
    if st != 200:
        sys.exit(f"Ошибка токена: {st} {me.get('message')}")
    print(f"авторизован: {me.get('login')}")

    st, rel = call("GET", f"{API}/repos/{full}/releases/tags/{TAG}")
    if st == 404:
        st, rel = call("POST", f"{API}/repos/{full}/releases", {
            "tag_name": TAG, "name": RELEASE_NAME, "body": BODY, "draft": False, "prerelease": False,
        })
        print(f"релиз {TAG} создан: {st}")
    else:
        st2, _ = call("PATCH", f"{API}/repos/{full}/releases/{rel['id']}", {
            "name": RELEASE_NAME, "body": BODY,
        })
        print(f"релиз {TAG} найден, обновлён: {st2}")
    if st not in (200, 201):
        sys.exit(f"Не создан релиз: {st} {rel}")
    rel_id = rel["id"]

    # удалить старый ассет с тем же именем (идемпотентность)
    st, assets = call("GET", f"{API}/repos/{full}/releases/{rel_id}/assets")
    for a in assets:
        if a["name"] == ASSET_NAME:
            st2, _ = call("DELETE", f"{API}/repos/{full}/releases/assets/{a['id']}")
            print(f"старый ассет удалён: {st2}")

    with open(ZIP_PATH, "rb") as f:
        blob = f.read()
    print(f"загрузка {ASSET_NAME} ({len(blob)/1e6:.1f} МБ)…")
    st, up = call("POST", f"{UPLOADS}/repos/{full}/releases/{rel_id}/assets?name={ASSET_NAME}", blob, ctype="application/zip")
    if st not in (200, 201):
        sys.exit(f"Не загружен ассет: {st} {up}")
    print(f"OK: {up.get('browser_download_url')} ({up.get('size', 0)/1e6:.1f} МБ)")


if __name__ == "__main__":
    main()
