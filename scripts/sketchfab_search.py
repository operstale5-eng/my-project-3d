#!/usr/bin/env python3
"""Search Sketchfab Data API v3 for downloadable models for the russian-island game."""
import json
import subprocess
import time
import urllib.parse
import sys

API = "https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=10&q="

CATEGORIES = [
    (1,  "Маяк", ["lighthouse", "lighthouse tower"]),
    (2,  "Водонапорная башня", ["water tower", "watertower"]),
    (3,  "Пожарная вышка", ["fire lookout tower", "watchtower forest"]),
    (4,  "Радиовышка/мачта", ["radio tower", "lattice tower", "communication tower"]),
    (5,  "Тюремная вышка", ["prison tower", "guard tower", "watchtower concrete"]),
    (6,  "Колесо обозрения", ["ferris wheel", "ferris wheel park"]),
    (7,  "Карусель", ["carousel", "merry go round"]),
    (8,  "Аттракционы парка", ["amusement park ride", "swing ride"]),
    (9,  "Буровая вышка", ["oil derrick", "oil rig pumpjack", "pumpjack"]),
    (10, "Газовый факел", ["gas flare stack"]),
    (11, "Экскаватор", ["excavator", "caterpillar excavator"]),
    (12, "Козловой/портальный кран", ["gantry crane", "portal crane"]),
    (13, "Портальный кран порта", ["harbor crane", "container crane"]),
    (14, "Башенный кран", ["tower crane"]),
    (15, "Элеватор/силосы", ["grain elevator", "grain silo", "silo tower"]),
    (16, "Обсерватория", ["observatory dome", "observatory telescope"]),
    (17, "Пионерлагерь/бревенчатые домики", ["log cabin", "log house wooden"]),
    (18, "Метеостанция", ["weather station", "weather mast instruments"]),
    (19, "Аэродромный ангар", ["aircraft hangar", "hangar aviation"]),
    (20, "Самолёт АН-2", ["antonov an-2", "an-2 aircraft"]),
    (21, "Дрезина/вагонетка", ["mining cart trolley", "rail handcar"]),
    (22, "Узкоколейка", ["narrow gauge locomotive", "narrow gauge railway"]),
    (23, "Водокачка ж/д", ["water tower railway", "water column steam"]),
    (24, "Мотодельтаплан", ["ultralight aircraft", "powered paraglider trike"]),
    (25, "Кабина канатной дороги", ["cable car gondola", "ropeway cabin"]),
    (26, "Санки/снегоход", ["snowmobile", "sled winter"]),
    (27, "Пляжный зонт/шезлонг", ["beach umbrella lounger"]),
    (28, "Скамейка/урна/уличная мебель", ["park bench", "street bench"]),
    (29, "Детская площадка", ["playground swing", "playground slide"]),
    (30, "Топиарий/садовые фигуры", ["garden topiary"]),
    (31, "Автобусная остановка", ["bus stop shelter", "bus stop"]),
    (32, "Дорожные знаки", ["road signs set", "traffic signs"]),
    (33, "Телефонная будка/киоск", ["phone booth", "newsstand kiosk"]),
    (34, "Хижина рыбака", ["fisherman hut", "fishing hut"]),
    (35, "Пирс/причал", ["wooden pier dock", "fishing pier"]),
    (36, "Ферма", ["farm barn", "farmhouse", "farm windmill"]),
    (37, "Ветряная мельница", ["windmill farm"]),
    (38, "Свая/док", ["boat dock", "dock pilings"]),
    (39, "Химзавод/завод", ["factory building", "industrial plant"]),
    (40, "Подстанция/трансформатор", ["electrical substation", "power transformer"]),
    (41, "Контейнер морской", ["shipping container", "cargo container"]),
    (42, "Ящик военный", ["military crate", "ammo crate"]),
    (43, "Палатка/бивак", ["tent camp", "military tent"]),
    (44, "Зиплайн/скалодром", ["zipline", "climbing wall"]),
    (45, "Сейф/шкаф", ["safe vault", "metal cabinet"]),
    (46, "Гараж-ракушка", ["carport garage", "garage metal"]),
    (47, "Колонка бензиновая старая", ["gas pump vintage", "petrol pump"]),
    (48, "Велосипед", ["bicycle"]),
    (49, "Мотоцикл", ["motorcycle"]),
    (50, "Плот/лодка рыбацкая", ["fishing boat", "wooden rowboat"]),
]


def fetch(query):
    url = API + urllib.parse.quote(query)
    for attempt in range(3):
        try:
            out = subprocess.run(
                ["curl", "-s", "--max-time", "30", url],
                capture_output=True, text=True, timeout=40
            ).stdout
            if not out.strip():
                time.sleep(2)
                continue
            data = json.loads(out)
            if "results" in data:
                return data["results"]
        except (json.JSONDecodeError, subprocess.TimeoutExpired):
            time.sleep(2)
    return []


def main():
    raw = {}
    for num, name, queries in CATEGORIES:
        raw[str(num)] = {"name": name, "queries": {}}
        for q in queries:
            res = fetch(q)
            raw[str(num)]["queries"][q] = [
                {
                    "uid": r.get("uid"),
                    "name": r.get("name"),
                    "viewerUrl": r.get("viewerUrl"),
                    "likeCount": r.get("likeCount", 0),
                    "vertexCount": r.get("vertexCount", 0),
                    "faceCount": r.get("faceCount", 0),
                    "animationCount": r.get("animationCount", 0),
                    "license": (r.get("license") or {}).get("label", "unknown"),
                    "glbSize": ((r.get("archives") or {}).get("glb") or {}).get("size"),
                }
                for r in res
            ]
            time.sleep(0.35)
        total = sum(len(v) for v in raw[str(num)]["queries"].values())
        print(f"[{num}/50] {name}: {total} raw results", file=sys.stderr)

    with open("/home/z/my-project/scripts/sketchfab_raw.json", "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    print("saved to sketchfab_raw.json", file=sys.stderr)


if __name__ == "__main__":
    main()
