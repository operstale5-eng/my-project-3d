#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sketchfab Data API v3 search: downloadable models, 61 categories for the russian-island game (winter/soviet city)."""
import json, subprocess, time, urllib.parse, sys

API = "https://api.sketchfab.com/v3/search?type=models&downloadable=true&sort_by=-likeCount&count=24&q="

CATS = [
 ("A1",  "Чайка",            ["seagull", "gull bird"]),
 ("A2",  "Ворона",           ["crow", "raven bird"]),
 ("A3",  "Бабочка",          ["butterfly"]),
 ("A4",  "Олень",            ["deer stag", "elk"]),
 ("A5",  "Лиса",             ["fox"]),
 ("A6",  "Заяц",             ["hare", "rabbit"]),
 ("A7",  "Рыба",             ["fish realistic", "pike fish"]),
 ("A8",  "Краб",             ["crab"]),
 ("A9",  "Дрон",             ["quadcopter drone", "drone"]),
 ("A10", "Кабан",            ["wild boar"]),
 ("B11", "Пятиэтажка",       ["soviet apartment building", "panel house khrushchevka", "soviet building"]),
 ("B12", "Девятиэтажка",     ["soviet apartment block"]),
 ("B13", "Частный дом",      ["russian village house", "dacha house"]),
 ("B14", "Изба",             ["izba", "russian log house"]),
 ("B15", "Магазин/киоск",    ["corner store", "grocery shop building"]),
 ("B16", "Гаражи",           ["garage block", "garage row"]),
 ("B17", "Забор бетон",      ["concrete fence", "concrete barrier fence"]),
 ("B18", "Забор дерево",     ["wooden fence"]),
 ("B19", "ЛЭП опора",        ["power pylon", "transmission tower"]),
 ("B20", "Фонарь",           ["street light pole", "street lamp"]),
 ("B21", "Остановка",        ["bus stop pavilion"]),
 ("B22", "Радиатор",         ["radiator cast iron"]),
 ("B23", "Мебель",           ["soviet furniture"]),
 ("B24", "Кухня хрущёвки",   ["soviet kitchen"]),
 ("C25", "Канистра",         ["jerry can", "fuel canister"]),
 ("C26", "Бочка",            ["oil barrel", "metal drum"]),
 ("C27", "Ящик деревянный",  ["wooden crate box"]),
 ("C28", "Конус",            ["traffic cone"]),
 ("C29", "Аптечка",          ["first aid kit"]),
 ("C30", "Бинт",             ["bandage"]),
 ("C31", "Консервы",         ["canned food", "tin can"]),
 ("C32", "Граната",          ["f1 grenade", "rgd-5"]),
 ("C33", "Патроны",          ["ammo box small", "cartridges"]),
 ("C34", "Рация",            ["baofeng radio", "walkie talkie"]),
 ("C35", "Компас",           ["compass brass"]),
 ("C36", "Бинокль",          ["binoculars"]),
 ("C37", "Нож",              ["hunting knife"]),
 ("C38", "Зажигалка",        ["zippo lighter"]),
 ("C39", "Фонарик",          ["flashlight maglite"]),
 ("C40", "Рюкзак",           ["backpack military"]),
 ("C41", "Каска",            ["military helmet"]),
 ("C42", "Бронежилет",       ["body armor vest", "plate carrier"]),
 ("C43", "Мина",             ["land mine", "claymore"]),
 ("C44", "Дымовая шашка",    ["smoke grenade"]),
 ("C45", "Удочка",           ["fishing rod"]),
 ("C46", "Снеговик",         ["snowman"]),
 ("C47", "Снежная крепость", ["snow fort"]),
 ("C48", "Гирлянда",         ["christmas lights string", "garland christmas"]),
 ("C49", "Ёлка нарядная",    ["christmas tree decorated", "christmas tree ornaments"]),
 ("C50", "Ель/пихта HQ",     ["fir tree scan", "spruce tree", "norway spruce"]),
 ("C51", "Сосульки",         ["icicles"]),
 ("C52", "Сугроб",           ["snow pile", "snow mound"]),
 ("D53", "Камень",           ["rock scan", "boulder scan"]),
 ("D54", "Пень",             ["tree stump"]),
 ("D55", "Валежник",         ["dead wood branches"]),
 ("D56", "Мох",              ["moss ground"]),
 ("D57", "Гриб",             ["mushroom amanita"]),
 ("D58", "Трава зимняя",     ["dry grass winter", "dead grass"]),
 ("E59", "Облака",           ["volumetric clouds"]),
 ("E60", "Луна",             ["moon high poly"]),
 ("E61", "Поезд",            ["train wagon"]),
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
                time.sleep(2); continue
            data = json.loads(out)
            if "results" in data:
                return data["results"]
        except (json.JSONDecodeError, subprocess.TimeoutExpired):
            time.sleep(2)
    return []

def main():
    raw = {}
    for cid, name, queries in CATS:
        raw[cid] = {"name": name, "queries": {}}
        for q in queries:
            res = fetch(q)
            raw[cid]["queries"][q] = [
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
            time.sleep(0.3)
        total = sum(len(v) for v in raw[cid]["queries"].values())
        print(f"[{cid}] {name}: {total} raw", flush=True)

    with open("/home/z/my-project/scripts/sf2_raw.json", "w", encoding="utf-8") as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    print("SAVED sf2_raw.json", flush=True)

if __name__ == "__main__":
    main()
