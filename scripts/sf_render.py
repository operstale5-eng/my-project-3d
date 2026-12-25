#!/usr/bin/env python3
"""Render final structured list (markdown text) from verified shortlist."""
import json

S = json.load(open("/home/z/my-project/scripts/sf_shortlist.json"))
LIC_MAP = {
    "CC Attribution": "CC-BY",
    "CC Attribution-ShareAlike": "CC-BY-SA",
    "CC0 Public Domain": "CC0",
}


def size_h(b):
    if not b:
        return "?"
    if b < 1024 * 1024:
        return f"{b/1024:.0f}КБ"
    mb = b / 1e6
    return f"{mb/1024:.1f}GB" if mb >= 1024 else f"{mb:.1f}МБ"


def faces_h(f):
    if f is None:
        return "?"
    return f"{f/1000:.0f}К" if f >= 1000 else str(f)


def slug_url(m):
    # viewerUrl is canonical https://sketchfab.com/3d-models/<slug>-<uid> when available
    r = m.get("viewer")
    return r


CATS = {
    "1": ("1. Советские/деревенские заброшенные объекты", [
        ("Остановка СССР", "bus stop"),
        ("Киоск/ларёк", "kiosk"),
        ("Таксофон", "payphone"),
        ("Детская площадка СССР", "playground"),
        ("Почтовый ящик", "mailbox"),
    ]),
    "2": ("2. Промзона", [
        ("Трубы (модульные/наборы)", "pipes"),
        ("Заводские трубы (дымовые)", "chimney"),
        ("Дымовые трубы набор", "smokestacks"),
        ("Вентмашины/крышные блоки", "roof vents"),
        ("Краны", "crane"),
        ("Конвейер", "conveyor"),
    ]),
    "3": ("3. Природа", [
        ("Пни", "stump"),
        ("Брёвна/поваленные деревья", ("log", "fallen tree", "log/stump")),
        ("Камни/валуны", ("boulder", "boulders", "rock set", "rocks")),
        ("Кусты/ежевика", ("bush", "bushes")),
        ("Лопухи/сорняки", ("burdocks", "weeds", "undergrowth")),
        ("Грибы/мухоморы", ("mushrooms", "fly agaric", "amanita", "mushrooms scan")),
        ("Камыш/рогоз", ("cattail", "ground cover")),
    ]),
    "4": ("4. Лодки/море", [
        ("Лодки", ("rowboat", "fisher boat", "fishing boat", "docked boat", "old wooden boat")),
        ("Снасти/сети", ("fishing supplies", "fishing set", "fishing net", "square net")),
        ("Буи", ("buoy", "fishnet buoy")),
        ("Спасательные круги", ("life preserver", "lifebuoy")),
        ("Якоря", ("anchor", "anchor+chain", "anchor CC0")),
    ]),
    "5": ("5. Военное/милитари", [
        ("Противотанковые ежи", ("hedgehog+wire", "tank trap", "czech hedgehog", "concrete hedgehog", "hedgehog scan")),
        ("Колючка (в т.ч. катушки)", ("wire spool", "barbed fence", "barbed wire")),
        ("Армейские палатки", ("military tent", "large tent")),
        ("Полевые радиостанции", ("A7B radio", "RBM radio", "RBM-1 radio", "R-354 radio", "R-159 radio")),
        ("Полевые укрепления", ("outpost kit CC0", "trench pack")),
    ]),
    "6": ("6. Дороги/городская инфраструктура", [
        ("Дорожные знаки СССР", ("road signs", "road sign decals", "soviet road signs", "soviet environment")),
        ("Отбойники/барьеры", ("guardrail", "steel barrier", "concrete barrier", "barricade set")),
        ("ГАИшный пост/блокпост", ("checkpoint gate", "roadblock scan", "roadblock")),
        ("Трамвайные рельсы", "tram rails"),
        ("Шаурма/гриль", ("kebab cart", "doner grill")),
        ("Остановка с часами / горпропсы", "city props incl clock"),
        ("Советские фонари", ("soviet streetlights", "soviet streetlights 2", "CSSR streetlamp")),
    ]),
}

VIEWER = {m["uid"]: m.get("viewer") for m in S}

lines = []
for cat_id, (cat_title, subs) in CATS.items():
    lines.append(f"\n## {cat_title}")
    for sub_title, themes in subs:
        if isinstance(themes, str):
            themes = (themes,)
        rows = [m for m in S if m["cat"] == cat_id and m["theme"] in themes]
        # sort: prefer <100K faces, then by likes
        rows.sort(key=lambda m: ((m["faces"] or 0) >= 100000, -(m["likes"] or 0)))
        if not rows:
            continue
        lines.append(f"\n**{sub_title}**")
        for m in rows:
            lic = LIC_MAP.get(m["license"], m["license"])
            url = VIEWER.get(m["uid"]) or f"https://sketchfab.com/3d-models/{m['uid']}"
            note = ""
            if m["faces"] and m["faces"] >= 100000:
                note = " ⚠ тяжёлая"
            lines.append(
                f"- [{m['name']}]({url}) — {m['author']} — {lic} — "
                f"{faces_h(m['faces'])} полигонов — {size_h(m['gltf_size'])} gltf — "
                f"{m['likes']} лайков{note} — uid `{m['uid']}`"
            )

text = "\n".join(lines)
with open("/home/z/my-project/scripts/sf_final_list.md", "w") as f:
    f.write(text)
print(text)
