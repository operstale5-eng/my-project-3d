#!/usr/bin/env python3
"""Build final curated catalog for the game from raw API data."""
import json
import re

RAW = "/home/z/my-project/scripts/sketchfab_raw.json"

# Curated picks: (category_num, [uids in priority order], note)
PICKS = {
    1:   (["1a85945dd2a840f594bf6cb003176a54", "dab98033118949728804bfc5f4076b8f",
           "3a479e4262384bbb95ff4058565fa6ea", "3eac61535005406885ad708b4eb375e9"], ""),
    2:   (["2a3963db4c1a41b2be7efccccdb0e597", "69811beb5b2d4c31901b3c99e1fcf219",
           "26d406d97898452f974657d2d2ff4189"], ""),
    3:   (["f7b4e5e0c64a4ec5a5331609c943ef2f", "10321bc65499492091b1df4e6b5737a4",
           "68810d2e05bf47a4bd6e5aad39369fa4"], ""),
    4:   (["f17b20e7e13546efac44aff1f097ef25", "e0bd9e8f693c496280e0afeb32fece26",
           "007aa5a3a4124e3f937f031b5cab587e", "b8eed63bd8ae4234a187f6b6420d27d5"], ""),
    5:   (["042f327a0f4c4fc9bf458903666bb257", "297014fb7169430080905b73249e9db7",
           "efe805287cb64c3082437beabbf01b87"], ""),
    6:   (["8e2be4f8958246aea77c868b42bdde6b", "675ab80b477b40f280b7311f81fee730",
           "217ecd30faa54f20b03d8f0ad9ece9ee"], "Pripyat ferris wheel — идеален по атмосфере"),
    7:   (["fa6e353954f8424f9f466571d8ae949e", "ab3bd8f68e3b4ab787961e77eafec4b2",
           "7c236a86366b41b9b037f3a279381101", "43372a3a4f5c4ecbb78566048f26e66b"], ""),
    8:   (["129d5b6d34464f8c9b95c2b20d290dfe", "2f6ad11285204789b488e4e12fd9b991",
           "670b5427693348d7994f7cacc42abdd8"], ""),
    9:   (["7c5fdd845bf54d3e80d954bd4b08c5b5", "08f0fc1d37d74831912c7b9c59c84d5a",
           "a98fc092d9fc480c8da57032f03eb916"], ""),
    10:  (["3b28449528b444079b68d31599be9efc", "6292f80bb91e46b19242b6d53aae976b"],
          "слабая категория: отдельного factory-flare CC-BY нет, только факел-пламя и НС-рефинери"),
    11:  (["3dde2c846cc54a4d9fabcc821c9b9caa", "5f195244108c46e495a1e78040f02f7e",
           "a805e66f565a412682ac8ce45ab9ac3e", "3c4d505819294b4982a67218fa8baaa2"], ""),
    12:  (["76119b46c26f436ba78f4b53c98fc935", "de8c4164d41742b395f78c20231d18b8",
           "bc7c7028f0d34b03a2605ba11113f257"], ""),
    13:  (["4964eaa7634e47c9bac4c2a74fa91c20", "d4d582ebd707426f93f1f5a9cdd0ce03"],
          "Port crane Sokol — советский портальный кран «Сокол»"),
    14:  (["49851dc7a51b43bda6aea06856c26a85", "0f8befc223734608a5d54aad4904951f",
           "0667cfae11e44969978ab28eea512d84", "1a4e43ec639d43d29d406a6e52ab7f94"],
          "KB-674 и KB-405 — советские башенные краны"),
    15:  (["21c710f0406a4b109fd0c64bcf6abe1f", "342892c5b0ff4519a2327d05316e266c",
           "f56b660123b542d6b979f775ab157175", "a7814afddf2b4736a65e551a4e8ff1ed"], ""),
    16:  (["054888d178794b49b4c97a2e2a13489b", "c26c5d32954a4908a71ff04c1be88bd4",
           "95cdd1bfbcae44d087a17ac8abbd8dd7"], ""),
    17:  (["2657189dbdff49fdb20ba33d6ebd5c52", "f4540e14dd8d447d958336e184ffcf8f",
           "94ed8fca6efa48eaabe37b62da2fd333", "21bf3df011b147598cdb43fea839cef7"], ""),
    18:  (["ad8573d0135f4966951eac528f4c4d65", "0a1d7e5a7bbc40f1904b290c06c7b49c",
           "fc57a36162f2412fab6f016ec2b23cb8"], ""),
    19:  (["a5b17ba2e3494873abd313f720097614", "cf6a8925f591421a9b82c28c61ad4c47",
           "d86713d61b4941378a6ad21569e0cbac", "bad8c6349749480d85ee58f8d1a9355b"], ""),
    20:  (["1e89839f5a3a4299a776a8a4cd4a15f9", "8f62ab4eacbc430186d85a7029d7d156"],
          "An-2R под CC0 — главная находка"),
    21:  (["3912b1c58fab411f8f5d1f12efb4fa3a", "3adafd33222d4312b00084215778a88e",
           "98e4e35e21444a32a3e63008cc975ac7"], "Resiina — дрезина (финск.)"),
    22:  (["4579db0196964cca89d322bfb930f67d", "9863ce9aa4c449758a304a92dbb03d6f",
           "1f0fbb5604b743eba471223a10788594", "3030b8cbf0eb41d28635caa897595b8a"],
          "RZD TU2 — тепловоз узкоколейки ТУ2"),
    23:  (["0048da8a48f14bf1ba7ad6a5389ef0e4", "fd697abf242341ff94b74cb349da7282",
           "6a7b2f2030344892a9bc16532c180e07"], "RZD Water Tower Chulkovo — реальная ж/д водокачка"),
    24:  (["0046f6ba03fa4920ae0111a653455913", "b655fc12d7784997987fdb2a6c8961b0",
           "4b1c90cce7f14fa3bcbade0bb8c3d855", "0452c969d0bc44ff8de463e0b94dfb67"],
          "Paramotor = мотодельтаплан; остальные — лёгкие/сверхлёгкие СВС"),
    25:  (["a8fabd3e955643a2a9e9f09bd46635db", "5eda363ec26d4d1d86f39e7c1b0fdbb6",
           "ac67f5b003e143d5adb6ae11e9e35def", "e48fd0aae63240dcb5c96a7986876303"],
          "Ski gondola + lift station — гондола с станцией"),
    26:  (["96eca5d1835441f39eae83cb67f80529", "b401b7ee6127461bb338ec1ab2c6e9c9",
           "6f521686830b42728a1b9bf300a2e62a", "576b2616bcfd4582a726fbce35aeeaee"], ""),
    27:  (["6e0e5cc33a1542679f8383e9e260eb90", "1014ad7c8a4c4aa8ba5e88fc6151aa4f",
           "66c18ecd7a834d4a99dabc46b5ee6e4a"], "низкий приоритет"),
    28:  (["84426d6537ac4cdc837d602ccabe7036", "01a5b64427984632bb44242da3813bb1",
           "741e544242a9481fa54c1f7bca6e92b2"], "Street Props — набор: урны, гидранты и пр."),
    29:  (["7901a2157cd94deda3d1e9621f9f04fc", "e59c8559ba42463881732790dcbfbb3c",
           "8712f53da0e04736802f1bc84ca7df97", "d651d2c7e8f74732a61fdbeace61f86c"], ""),
    30:  (["0e0f299c08a848048a8f39aaeac111ec", "ac98e638a0994e9e96884d7189af56eb"],
          "слабая категория: топиариев мало, в основном сканы парков"),
    31:  (["fe4d132434c24e1c8447a6d1190e8c6d", "619d27fc93f24be1a7d6994906ca4620",
           "6cc9ea3b4d5b42628b19de84997f89ed"], "Old Soviet Bus Stop — советская остановка"),
    32:  (["c39bf97110494b5db3de84165211f592", "e8a1cfe8e0254e4e8b9edaf96c23e259",
           "27a6775c51e44bfda8e1ac8725eb3e9e"], ""),
    33:  (["825cbc3f3b4c4862820e1e20c7113eba", "f52615a329da4908a42f5fae1d0f37d1",
           "d7159f092893464689e9255488f150e3", "882bfc1b677f48eb82d6dc9f7516c299"],
          "Post-Soviet Kiosk (psx) — постсоветский киоск, 52 вершины"),
    34:  (["53893f30793b40bd9a26089955b58705", "351c92f6c0274fb39b24bd2668eaabae",
           "04ed348fa2fa43f6945777ec0948336c"], ""),
    35:  (["3c21842960a74452a13609a584f38762", "32003039ff8a4a83842c0fd5ba87b848",
           "5bf117cb734a46559d10971c3098165c", "319d7bbfc0774ec29f7503d3d393857a"], ""),
    36:  (["0e91a96ca6ee44569cf94972e30b5be4", "879d61d8dfc048548ee380cace6f79d3",
           "a324ba0bdf95402ba61f153852dc3312"], ""),
    37:  (["a7780e3667954bbf97bb619cb8a3e272", "11523012f4424ff9acc9b9a3a7d46603",
           "92f751dab03e4a2792348a21b3673ec1"], ""),
    38:  (["a2d3be37c4184bc79480912a625a50f1", "23f5c3552c5e4cd783e1fafb2f704a91",
           "c4c3548d6aab46c9ae40a2c86ea01c3f"], "Mooring Post / Bollard — причальные сваи/кнехты (сканы)"),
    39:  (["e0b0d0342be24e6c923319991a2a4d3d", "0dafa7aaadfd4666bb4a32776c84b14e",
           "c08537c06acd46bba24ad8251bcdf941", "7d3bc4d7ce6d48d9986a664d48f3cca1"], ""),
    40:  (["687f2d25e1e24d1386b4cbd3f7986eb6", "8560cc18ba4a443096e94584d215dea5",
           "fd01521490ec4cabba4c89d113fdde23"], "Soviet Electrical Substation Old — советская подстанция"),
    41:  (["772f4be391a245f699c54e6cf157c58d", "2b787d1a02174d0bbca9eac34eb3a486",
           "f237d79d2a934a7589b9d9f1bdc42638"], ""),
    42:  (["bb1f5649dfa74315977e9706d5079a6f", "18c4b24cec7948a7930a3bc3ef1b0c33",
           "94b71a3bb3514fb991eccc66b714769f", "5ae3c72285474862a89d69c2f2ad2246"], ""),
    43:  (["e06d68ead08a4c44bfd5f826ecca4987", "441936f01497461cb226624da9a168db",
           "3f624d58d582430595179bdf9a156be3"], ""),
    44:  (["d64203d3daff407f9433221cd91c88fe", "6a9ff30ca1ff44d8957c774262b40eb4",
           "db8eb25739ec4207b51661b2be5273b6", "6ccb9c93e4744a59990a412844ce4fe9"],
          "слабая категория: зиплайны в основном Fortnite/Sonic fanart"),
    45:  (["20d25f3bae24417a9b6cc5ba690c62f5", "cc5b9909588c45a48f44df00b5a6de83",
           "4d49691a269745cabe0e1d5c1c3bef9b", "ccc250d7e54e4e4399ca3a8c2b477020"], ""),
    46:  (["3bee1e6181e24c87b0284e55923bc15e", "6a41040d37d04f2db74412013072f46f",
           "04d7e0fc5aa4442290a1fda78880d7e5", "4cc44fc1b4994744ba15094bb52047c4"], "carport = гараж-ракушка (навес)"),
    47:  (["7c188bdd8a8d4b9c8f5f6652009bd18c", "10812390a8ca490881c2ea0d2249de57",
           "4c6112baf2ff4d45aceaaf95bcf352e9", "76f8b45993f14303a5071e456b668290"],
          "Abandoned Soviet gas station — заброшенная советская АЗС"),
    48:  (["da6507928c0c4a5c8776008cdb9f747e", "25aa85eeba944baea33ce5cde985ca49",
           "1795f6e907634afda88fdaf45f67b279"], ""),
    49:  (["3446c094b7294fda869840896bd7eb22", "e432ce10cdc948bc9398cc40e0bd3880",
           "9b11e1c3226b4f7f8d4cd4c9a1b473e7", "38404e2077ca4b209cd2f1db30541b94"],
          "ИЖ Планета-2 и Днепр с коляской — советские мотоциклы"),
    50:  (["385b039e95754dca8d8c045ed0c515cf", "6e33005fba3542a2aa61e187321d465e",
           "eb459efb50d643a2b5112806e5530bef", "172f7b2cddb942c4a6867e55bea4c47a"], ""),
}

NAMES = {
    1: "Маяк", 2: "Водонапорная башня", 3: "Пожарная вышка", 4: "Радиовышка/мачта",
    5: "Тюремная вышка", 6: "Колесо обозрения", 7: "Карусель", 8: "Аттракционы парка",
    9: "Буровая вышка/качалка", 10: "Газовый факел", 11: "Экскаватор",
    12: "Козловой/портальный кран", 13: "Портовый кран", 14: "Башенный кран",
    15: "Элеватор/силосы", 16: "Обсерватория", 17: "Бревенчатые домики",
    18: "Метеостанция", 19: "Аэродромный ангар", 20: "Самолёт АН-2",
    21: "Дрезина/вагонетка", 22: "Узкоколейка", 23: "Водокачка ж/д",
    24: "Мотодельтаплан", 25: "Кабина канатной дороги", 26: "Снегоход/санки",
    27: "Пляжный зонт/шезлонг", 28: "Скамейка/урна/уличная мебель",
    29: "Детская площадка", 30: "Топиарий/садовые фигуры", 31: "Автобусная остановка",
    32: "Дорожные знаки", 33: "Телефонная будка/киоск", 34: "Хижина рыбака",
    35: "Пирс/причал", 36: "Ферма", 37: "Ветряная мельница", 38: "Свая/док",
    39: "Химзавод/завод", 40: "Подстанция/трансформатор", 41: "Контейнер морской",
    42: "Ящик военный", 43: "Палатка/бивак", 44: "Зиплайн/скалодром",
    45: "Сейф/шкаф", 46: "Гараж-ракушка", 47: "Колонка бензиновая старая",
    48: "Велосипед", 49: "Мотоцикл", 50: "Плот/лодка рыбацкая",
}


def slugify(name):
    s = name.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:60].strip("-") or "model"


def main():
    with open(RAW, encoding="utf-8") as f:
        raw = json.load(f)

    # index all results by uid
    idx = {}
    for cat in raw.values():
        for items in cat["queries"].values():
            for r in items:
                idx.setdefault(r["uid"], r)

    out_lines = []
    covered, weak = 0, []
    for num in sorted(PICKS):
        uids, note = PICKS[num]
        out_lines.append(f"\n{num}. {NAMES[num]}" + (f" — {note}" if note else ""))
        found = 0
        for uid in uids:
            r = idx.get(uid)
            if not r:
                out_lines.append(f"  !! uid not found in raw data: {uid}")
                continue
            mb = (r["glbSize"] or 0) / 1_048_576
            anim = " [АНИМАЦИЯ]" if (r["animationCount"] or 0) > 0 else ""
            slug = slugify(r["name"] or "model")
            name = (r["name"] or "").replace("|", "/")
            out_lines.append(
                f"  sketchfab.com/3d-models/{slug}-{uid} | {name} | "
                f"лайков {r['likeCount']} | вершин {r['vertexCount']:,} | "
                f"~{mb:.1f}МБ | {r['license']}{anim}"
            )
            found += 1
        if found:
            covered += 1
        if num in (10, 30, 44):
            weak.append(num)

    out_lines.append("")
    out_lines.append(f"ИТОГО: закрыто {covered}/50 категорий; слабые (нашлось, но выбор мал/нерелевантен): "
                     f"{', '.join(str(n) + ' ' + NAMES[n] for n in weak)}.")

    text = "\n".join(out_lines)
    with open("/home/z/my-project/scripts/catalog.txt", "w", encoding="utf-8") as f:
        f.write(text)
    print(text)


if __name__ == "__main__":
    main()
