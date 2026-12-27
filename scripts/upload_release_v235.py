#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
upload_release.py — заливка StalnoyRevers-win_x64.zip в GitHub Releases
(репозиторий my-project-3d, тег v184). Идемпотентен: повторный запуск
заменит ассет с тем же именем. Токен не печатается и не сохраняется.

Использование (env — предпочтительно, токен не попадёт в ps):
    GITHUB_TOKEN=<fine-grained PAT> python3 scripts/upload_release.py
или: python3 scripts/upload_release.py <PAT>

PAT (fine-grained): только репозиторий my-project-3d,
Permissions → Repository permissions → Contents: Read and write.
"""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

REPO = "my-project-3d"
TAG = "v235"
RELEASE_NAME = "СТАЛЬНОЙ РЕВЕРС v235 «МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ» — ДЕСКТОП (Windows)"
ASSET_NAME = "StalnoyRevers-win_x64_v235.zip"
ZIP_PATH = "/home/z/my-project/download/StalnoyRevers-win_x64.zip"
DEFAULT_OWNER = "operstale5-eng"  # аккаунт, подтверждённый через MCP get_me
API = "https://api.github.com"
UPLOADS = "https://uploads.github.com"

TOKEN = (os.environ.get("GITHUB_TOKEN") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
if not TOKEN:
    sys.exit("Ошибка: задай токен: GITHUB_TOKEN=<PAT> python3 scripts/upload_release.py")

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
    if not os.path.isfile(ZIP_PATH):
        sys.exit("Ошибка: нет файла " + ZIP_PATH)
    size = os.path.getsize(ZIP_PATH)
    sha256 = hashlib.sha256(open(ZIP_PATH, "rb").read()).hexdigest()
    print("Архив: {} — {:.1f} МБ".format(ASSET_NAME, size / 1048576))
    print("SHA256:", sha256)

    # 1) владелец токена (для fine-grained PAT /user обычно доступен)
    st, me = call("GET", API + "/user")
    owner = (me or {}).get("login") or DEFAULT_OWNER
    if st != 200:
        print("GET /user → HTTP {} (ок для fine-grained): использую владельца {}".format(st, DEFAULT_OWNER))
    full = "{}/{}".format(owner, REPO)
    print("Аккаунт токена:", owner)

    # 2) репозиторий
    st, repo = call("GET", API + "/repos/" + full)
    if st != 200:
        sys.exit("Ошибка: репозиторий {} недоступен (HTTP {}): {}\n"
                 "PAT должен быть выдан на репозиторий my-project-3d (Contents: RW).".format(full, st, repo))
    if repo.get("private"):
        print("ВНИМАНИЕ: репозиторий приватный — скачивание ассета потребует входа в GitHub.\n"
              "(Публичным НЕ делать: в истории старых коммитов есть служебные токены.)")
    print("Репозиторий:", full)

    body = (
        "- МАССОВЫЙ ЛУТ В ИСХОДНОМ КАЧЕСТВЕ (как машины/колесо обозрения): жилет и шлем — Summer Engine GLB (12МБ сжаты до 200КБ Draco+WebP, MOLLE-подсумки, PASGT с ПНВ-креплением), патроны 9мм/.45/5.56/7.62/12к, аптечка, медпакет, таблетки, морфин, энергетик, граната РГД-5 — оригиналы Sketchfab.\n"
        "- Замена на лету: пока GLB грузится — процедурные модели v234; после загрузки лежащий лут пересобирается автоматически.\n"
        "- Бинт/дым/болты/сигнальные — процедурные (узнаваемые, проверены): открытых GLB-версий нет, регистрация Sketchfab закрыта.\n"
        "- Оружие в руках больше не серые блоки: у 6 стволов v93 честные силуэты до загрузки FPS-китов.\n"
        "\n"
        "SmartScreen: Подробнее → Выполнить в любом случае (сборка без цифровой подписи).\n"
    )
 25+ сессий — теперь её нет ни в ките, ни в лесу.\n"
        "- FPS-пруф (live-зонд): треугольников на кадр 58М → 15-23М (−60-75%). Дальность деревьев 700→500 м.\n"
        "- Порог свапа страховки леса проходит только хвойными (7192/11194) — страховка убрана как раньше.\n"
        "- v212 в основе: GPU-индикатор, раскладка CPU+GPUмс, фикс зависаний.\n\n"
"Как запустить: распакуй архив, запусти StalnoyRevers-win_x64.exe (Windows 10/11).\n"
        "SmartScreen: «Подробнее» → «Выполнить в любом случае» (сборка без цифровой подписи).\n"
        "Управление — в README-запуск.txt внутри архива.\n\n"
        "SHA256: " + sha256
    )

    # 3) релиз по тегу (или создать)
    st, rel = call("GET", "{}/repos/{}/releases/tags/{}".format(API, full, TAG))
    if st == 200:
        rel_id = rel["id"]
        print("Релиз {} уже существует (id {}) — переиспользую.".format(TAG, rel_id))
    else:
        st, rel = call("POST", "{}/repos/{}/releases".format(API, full), {
            "tag_name": TAG,
            "name": RELEASE_NAME,
            "body": body,
            "draft": False,
            "prerelease": False,
        })
        if st != 201:
            sys.exit("Ошибка: не создался релиз (HTTP {}): {}".format(st, rel))
        rel_id = rel["id"]
        print("Релиз {} создан (id {}).".format(TAG, rel_id))

    # 4) удалить одноимённый ассет (идемпотентность перезапуска)
    st, assets = call("GET", "{}/repos/{}/releases/{}/assets".format(API, full, rel_id))
    for a in assets or []:
        if a.get("name") == ASSET_NAME:
            st2, _ = call("DELETE", a["url"])
            print("Старый ассет удалён (HTTP {}).".format(st2))

    # 5) загрузка ассета
    print("Загружаю {:.1f} МБ — это может занять несколько минут...".format(size / 1048576))
    data = open(ZIP_PATH, "rb").read()
    st, up = call(
        "POST",
        "{}/repos/{}/releases/{}/assets?name={}".format(UPLOADS, full, rel_id, ASSET_NAME),
        data=data,
        ctype="application/zip",
    )
    if st != 201:
        sys.exit("Ошибка: загрузка не удалась (HTTP {}): {}".format(st, up))
    if up.get("size") != size:
        sys.exit("Ошибка: размер на GitHub ({}) != локальному ({}) — перезапусти скрипт."
                 .format(up.get("size"), size))

    print("\nГОТОВО!")
    print("Скачивание:  " + str(up.get("browser_download_url")))
    print("Релиз:       https://github.com/{}/releases/tag/{}".format(full, TAG))


if __name__ == "__main__":
    main()
