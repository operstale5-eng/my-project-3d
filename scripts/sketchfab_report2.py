#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Final curated selection -> formatted list. All uids verified against API responses."""
import json, re, unicodedata

raw = json.load(open("/home/z/my-project/scripts/sf2_raw.json", encoding="utf-8"))
extra = json.load(open("/home/z/my-project/scripts/sf2_extra.json", encoding="utf-8"))
old = json.load(open("/home/z/my-project/scripts/sketchfab_raw.json", encoding="utf-8"))

POOL = {}
def add(rec):
    uid = rec["uid"]
    if uid not in POOL:
        POOL[uid] = rec
for cat in raw.values():
    for res in cat["queries"].values():
        for r in res: add(r)
for qs in extra.values():
    for res in qs.values():
        for r in res: add(r)
for cat in old.values():
    for res in cat["queries"].values():
        for r in res: add(r)

def slugify(name):
    s = unicodedata.normalize("NFKD", name or "none").encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s or "none"

def lic_short(lic):
    if lic in ("CC0", "CC0 Public Domain", "Public Domain", "CC0 Creative Commons"): return "CC0"
    if "ShareAlike" in lic: return "CC-BY-SA"
    if lic == "CC Attribution": return "CC-BY"
    return lic

def line(uid, note=""):
    r = POOL[uid]
    mb = (r["glbSize"] or 0) / 1048576
    anim = f"; анимаций {r['animationCount']}" if r["animationCount"] else ""
    url = f"sketchfab.com/3d-models/{slugify(r['name'])}-{uid}"
    n = f" — {note}" if note else ""
    return f"{url} | {r['name']} | лайков {r['likeCount']} | вершин {r['vertexCount']} | ~{mb:.1f} МБ | {lic_short(r['license'])}{anim}{n}"

REPORT = [
("A. СУЩЕСТВА", [
 ("1. Чайка", [
   ("f3fa166ff6bd4ffe8133f6f6eed74d64", "лучший HQ-скан"),
   ("73aed843190a4dfda55f2b65cc0f8d63", "анимированная стая, low-poly (вершин < 3К — как replacement только для дальних стай)"),
   ("dd79fddb754f47caa3145e7d184e3e58", "средний вариант"),
   ("cb1b6006dbb64f5ba321abf27e0f97f9", "фотограмметрия Herring Gull"),
 ]),
 ("2. Ворона (HQ вместо low-poly GLB)", [
   ("ec9c0ac738fd4495af334ea2092e8d89", "CC0! фотограмметрия ворона"),
   ("cb4ecf7a184d4ece916314516a6ec77f", "скан Corvus corax"),
   ("d5a9b0df4da3493688b63ce42c8a83e2", "анимированная, low-poly 1.2К вершин"),
 ]),
 ("3. Бабочка", [
   ("80f8d9a6dadc411e89ca366cb0cfb0d9", "анимация полёта loop"),
   ("1155effb97564974aa0553db3d5eed57", "реалистичная, CC-BY-SA"),
   ("8cbb353a590a469fa679107539496b9c", "HQ вариант"),
 ]),
 ("4. Олень (лучше elk_hq 4.7М)", [
   ("787834f9caa2474d9f1814b807c072d7", "реалистичный, 53 анимации, всего 4К вершин"),
   ("26e54fa5c1d74edba61f5c5a97c95798", "стилизованный, 53 анимации"),
   ("a224b24f8626408481c90e5fdce0f56f", "скан massive elk antler — рога лося"),
 ]),
 ("5. Лиса", [
   ("92c2a35e54664974b8564c674cc712da", None),
   ("fad88d036f764cceb3938549ca446c89", None),
   ("3278bddb17024f3287aa374cc1e9f6f6", "реалистичная стоячая поза"),
 ]),
 ("6. Заяц", [
   ("948938cd237d49a9868662213fa05543", "анимированный, 3 анимации"),
   ("c172b26caee64554b30a4da3ea734e80", None),
   ("68bd1f44762d4773a5e2e5a233380f03", None),
 ]),
 ("7. Рыба (щука)", [
   ("925bde79283242cf98b93d281259aa20", "Northern Pike — реалистичная щука"),
   ("e6ff1587b7804b76b6c850e741b96907", "судак"),
   ("208754914a844af0aa41df940fad709e", "щука, скан"),
 ]),
 ("8. Краб", [
   ("6cf206cdd27c4b42a0fc439ffb2e7505", "скан синего краба"),
   ("ba482cf822e84d11950924b79ea8ed5b", None),
   ("084c87634fab4f2bbc3a5866789014e3", "HQ скан"),
 ]),
 ("9. Дрон квадрокоптер", [
   ("294e79652f494130ad2ab00a13fdbafd", None),
   ("d471ea8c6235457b8e131842e2cf3783", "DJI FPV"),
   ("ca8f0f70a1014e77a6777dc248e9bf5a", "именно квадрокоптер"),
 ]),
 ("10. Кабан/вепрь", [
   ("12f708036ee4452b96c0352acb1c6fbf", "73 анимации"),
   ("80e5db899a484938b88b9e16251bb5a0", None),
   ("bc940109e8f6436c8460ab44f1d7fd93", "фотограмметрия"),
 ]),
]),
("B. ГОРОДСКАЯ СРЕДА", [
 ("11. Пятиэтажка панельная", [
   ("dd400ed693cf416e940c5b8e3107205e", "скан 4K, топ"),
   ("05229ac1d1f94e6c8cacaad91110c602", "low-poly 8K-текстуры"),
   ("deb2133873534b8ebec4c97e5c7f6c3b", "панелька с запечённым светом"),
   ("6449c71152c1451387094058571bc9f5", "брежнёвка"),
 ]),
 ("12. Девятиэтажка", [
   ("33a2b2901adc4b38ab83021b0837cd10", "девятиэтажка пост-совок, скан"),
   ("218130a3ab3c4c67baec224c214cda9c", "5-этажка+интерьер, 950К вершин — тяжёлая"),
   ("05229ac1d1f94e6c8cacaad91110c602", "low-poly (подходит и как 9эт с масштабом)"),
 ]),
 ("13. Частный дом русский", [
   ("857186ff54fd45ae85618c02ddd762c0", None),
   ("5545835e67164fb49900a9aee589feee", None),
   ("b8d2194e53ea400493d3d91eaaa156de", "дача"),
   ("ea38b75764834b77b791d51d49677cf2", "деревня Волгар"),
 ]),
 ("14. Деревенская изба", [
   ("63f35b42bf3f4b2cb8b15262d5d3b991", "традиционная изба"),
   ("b9b78aa1cf1c495b8f223feecebd661c", "low-poly game asset"),
   ("d2426d49006b42bd889cdbb14bc9d7d5", "дом с наличниками, скан"),
   ("1132188d478c454ebd03d2001fbef089", "русская печь (интерьер избы)"),
 ]),
 ("15. Магазин/киоск", [
   ("8a7a854f35f74cf6aae9000d3a9c6ea4", "пост-советский магазин, ассет-пак"),
   ("3671181c6d744cf78e5d93725b828e82", None),
   ("957dda4e5bc940d59d58f70c72478011", "киоск с овощами"),
   ("43ed53eaf78c4e518b2f34010d4cd5b0", None),
 ]),
 ("16. Гаражи", [
   ("fcf453872c2d4cfbad12197d072fbfc4", "советские гаражи, game-ready"),
   ("a1959927a98e4752bdb01b6e1f7f7d26", "ржавый гаражный блок"),
 ]),
 ("17. Забор бетонный ПО-2", [
   ("4b386f118e3f4d91bb9f535c86113f63", "именно ПО-2, скан"),
   ("44a71074b609419685d29f7c19100fee", "ПО-2 секция"),
   ("ba665a1b019f411980f679448197fbd8", "классический ж/б забор"),
   ("7353556221504d4fbee635f9e80c552b", "длинный грязный ж/б забор"),
 ]),
 ("18. Забор деревянный штакетник", [
   ("689c4692efc347328ed0daaa07effe5e", "скан"),
   ("c59c953b026743e898c59e009c9811b4", None),
   ("1514b58714ba4532af673b69804a1755", "game ready"),
 ]),
 ("19. ЛЭП опора", [
   ("9dd9b47ae5d347cfbba1e36217cc3d07", "пак опор ЛЭП"),
   ("d6d76f975e7944d48a41201adb24bb5b", "765kV опора"),
   ("8170e38c60824862810c9c5a6160add6", None),
   ("72b2db5379654983a292a40a322240cd", None),
 ]),
 ("20. Фонарь уличный", [
   ("b3534b9033a24f0aad2e1f9527bd4ca8", None),
   ("b7cebcfb4b1c4d4a97e22072800704ca", "викторианский, скан"),
   ("6881aa1e84b047d79860fa9297e05e22", None),
   ("0436d29dd2c44b74a27d4aee5f031796", "фонарь в снегу/льду — зимний вариант"),
 ]),
 ("21. Остановка автобуса совковая", [
   ("fe4d132434c24e1c8447a6d1190e8c6d", "Old Soviet Bus Stop — топ"),
   ("e79f70d2e8494f55a1982bb75ab507e4", "Bus Stop USSR"),
   ("cc3125710c554ac793bf797a6039fec4", "советская остановка, Армения (скан)"),
   ("1cc322c7d98f4f7794a326fa65809fb8", "устаревшая советская остановка"),
 ]),
 ("22. Радиатор/батарея", [
   ("cae9c196188245f0923aa298a9b1ab8c", "скан OXFORD"),
   ("f100fab40964464a99103ffe53e6b8f5", "PLAIN 3K"),
   ("c797974d7e73445cb22698260e3c78ef", None),
 ]),
 ("23. Мебель русская", [
   ("6888ffe47ea4447ebffc6745a2a8296f", "пак советской мебели low-poly"),
   ("ea1ea4d5847b4550bc58ef4107df6f94", "холодильник ЗИЛ"),
   ("0958b0ab4e2344cc847e14355f196512", "газовая плита"),
   ("acee1702ef954f0788943833fce961e4", "пост-советский обеденный набор"),
 ]),
 ("24. Хрущёвка интерьер/кухня", [
   ("fa72a23139bd4f59a2cd1354e7fbf075", "холодильник Минск-12Е"),
   ("acee1702ef954f0788943833fce961e4", None),
   ("ea1ea4d5847b4550bc58ef4107df6f94", None),
   ("0958b0ab4e2344cc847e14355f196512", None),
 ]),
]),
]

REPORT_C = [
("C. ПРЕДМЕТЫ/ЛУТ", [
 ("25. Канистра", [
   ("9738849ce0c54402beb1713841afb69f", "советская канистра — идеально для сеттинга"),
   ("675aa59ec1d945b784812ab6277d7903", "ржавая канистра, скан"),
   ("7b79616bd4534970a4dd6b25e28c38eb", None),
 ]),
 ("26. Бочка", [
   ("d8e9ced5cc11428280ffad57f96d8686", None),
   ("b973a95ff3bb478a941ccb06a70b14bb", None),
   ("f98003d19cd247f8aa4daad50c28512a", None),
   ("c23a50717e6e48a48a28fe571409c09c", None),
 ]),
 ("27. Ящик деревянный", [
   ("18c4b24cec7948a7930a3bc3ef1b0c33", None),
   ("86b334cc0ad64a68b9f9522947c2eb08", None),
   ("ddecbe4586594bddb4822a90c0cba222", "ящики low-poly (2К вершин)"),
   ("85c2607c40b84ee19c21a1342a911cb5", None),
 ]),
 ("28. Конус дорожный", [
   ("e03b1d2dfdc0416bb8324d15573ea60c", None),
   ("23c4dfca76a24bf0b21894847867af2a", "конусы + барьеры"),
   ("822f8e30bad4469e808b8c32d9c8aa10", "low-poly конусы"),
 ]),
 ("29. Аптечка", [
   ("42afc71afb2943078c61b183898eca9d", None),
   ("d588fee3c3a94c0d82884c2fc1505e9c", None),
   ("1cddab54c38b4513b4f64b86e0197197", "деревянный футляр, скан"),
   ("9be7228c7dfa4ec08e8dbfea5cbd5b39", None),
 ]),
 ("30. Бинт/медикаменты", [
   ("c25d4f2c91d345d6970bc5c1772bc1ec", "бинт на руку"),
   ("4561e45110044d5f854f1301a8a1f0bf", "скульпт бинта"),
   ("0a8390f8452646509cffddc304bc95db", "аптечка+патроны пак"),
 ]),
 ("31. Консервы/банка", [
   ("70a8473dd5ef4431a9184b75d09f0747", "советские жестянки молоко/мясо/рыба — топ для сеттинга"),
   ("05ba07794ad7405f89d36b9cd5856f28", "еда made in USSR"),
   ("e5ff8822349e4244a631b865a143447e", "масло моторное, банка"),
 ]),
 ("32. Граната Ф-1/РГД-5", [
   ("7f43e31f5f764738b79c5e8757ef153e", "Ф-1 game ready"),
   ("f0fc11f5ca53489a92caaa875e572ad8", "РГД-5"),
   ("886637c9482b4cc4960d0112684baac6", "РГД-5"),
   ("822accdc36c0440786500b014fe94571", "РГД-5 советская"),
 ]),
 ("33. Патроны/пачка", [
   ("5bbe41ff8c7942899a24a6c8b33590ba", "россыпь патронов"),
   ("7fae1b81aa1f4b438c9fa13456cdfad6", "патронные боксы ULTRA"),
   ("bb1f5649dfa74315977e9706d5079a6f", "аммо-боксы low-poly"),
 ]),
 ("34. Рация Баофенг", [
   ("6911c8e2419242f69574bbc748a73793", "именно Baofeng"),
   ("aff7fc139e114b96ab81834c1ad04670", "Yaesu VX-8"),
   ("e2af1db4c75d4bef9cd91a80aec16b86", None),
 ]),
 ("35. Компас", [
   ("657201873c364634833bdba71af3ecb3", "латунный компас-телескоп"),
   ("6df416a1aab14fe4a4b0f4f42108c56c", "геодезический компас 1820, скан"),
   ("a27bfab2a85d48e69f95e906f384ee22", "19 век, латунь"),
 ]),
 ("36. Бинокль", [
   ("063c8a88876040959c7d99bdf1ece98d", "Б-8 СССР 1935 — идеально для сеттинга (1К вершин)"),
   ("1b96c00ba9d0407b8b6ee819c66079ed", "б/у бинокль, скан"),
   ("edc832b6346c4f0e842c824ad8f7159b", None),
 ]),
 ("37. Нож", [
   ("9ea4800e3e3d4d869d5685fb2aea0815", "Uncle Henry LB7"),
   ("4a92883371414d22b61c31e1bf311927", None),
   ("0bd89653af9a4e919e2930ea4c0e54ad", "4K текстуры"),
   ("f088779fadce407483329b38685ea5d1", "Magnum survival"),
 ]),
 ("38. Зажигалка", [
   ("9a9cdaf66429455d8dd47e1d2919eb63", "Zippo 4096px"),
   ("ead916b4e53642599b5a4b7ef27b5c4e", None),
   ("971c1d001ce641d29330d263b9c7fd69", "бензиновая, 1.6М вершин"),
   ("fcef492f40cf4664bffdc81e1c31f003", "СССР «Черновцы»"),
 ]),
 ("39. Фонарик", [
   ("6e91c7000a8840e692ea3572aa612999", "советский военный фонарь — идеально"),
   ("d360e5c4e7f54b87b08f22e20d33d878", "MagLite в разборе"),
   ("9bf81e46da2942eb956f9fed8b8bd46d", None),
 ]),
 ("40. Рюкзак", [
   ("bb89dfa7ec13478e85645497dfeafdcd", "советский рюкзак"),
   ("f715167acdb24174a6258f31057e593b", None),
   ("2b4e4303a4ec42f69c3c91c16ea72828", None),
 ]),
 ("41. Каска/шлем", [
   ("c1516dc3d0ea420b9246334a94e5681e", "танковый шлем CVC"),
   ("1ea96998b36b426b9ae3a3eb994c9e89", None),
   ("1d1889514b5047189d64ea690777134a", "шлем+маска+шемаг пак"),
 ]),
 ("42. Бронежилет", [
   ("abe8e567ae72431384ee7535845b6f45", None),
   ("7c41d35e505c4057abe60f89537408bd", "low-poly пак"),
   ("7a0913ea879744bd939018dbc3e27b4b", "flak jacket скан"),
   ("615868fa676a4c4fa64a0f76f97a220e", "жилет Ratni (сербский)"),
 ]),
 ("43. Мина", [
   ("b087652da1b6446c856494df7804503c", "советская противотанковая мина — топ"),
   ("0ab9698d824b4c56a2728e5edea90aa4", "Claymore"),
   ("486238027ee340f68fb4c4c973734458", "Claymore"),
 ]),
 ("44. Дымовая шашка", [
   ("a85caca62b274aaa8708ee593e9de43a", None),
   ("f4356d459a4a4ca6bcbdbba6ced8a774", None),
   ("60b4c5871d7046a98d096431cfc350b7", None),
 ]),
 ("45. Удочка", [
   ("78991bf44cf54acb8660bef317d72c7a", "риг + анимация"),
   ("86c77e3d23d341cd90245c21402f68b9", None),
   ("43d7c0540bb3468f837b23543882434e", "бамбуковая"),
 ]),
 ("46. Снеговик", [
   ("7d683ce4a9c54f158cc73d65a16a9a29", None),
   ("40866883e11240cdada7bd1ee1528df7", None),
   ("1390c6cae6b34933a06a88502e284236", "low-poly"),
   ("e49e299a729e43928b5817b6c28158ad", "монстр-снеговик, 3 анимации"),
 ]),
 ("47. Снежки/снежная крепость", [
   ("a32a50455fcd477da49df1b53891a8de", None),
   ("d055f30b25bf4826aa44b73d6e868886", "две крепости"),
   ("004bbebd31274da78ed93e8c1ec558d8", "некоммерческая лицензия — только с осторожностью"),
 ]),
 ("48. Гирлянда/новогодняя", [
   ("82a67d28bc554f29b70c3300dc06bc3d", None),
   ("6167832a8ea04d0bb637315b45fb2d72", None),
   ("1c0ba51226534223ae20a4f46bf4317b", None),
   ("737143fb8a71464a83615333bc0ed172", None),
 ]),
 ("49. Нарядная ёлка HQ (замена 128px)", [
   ("0411ecc1b09c47e5b032e45dbbef14cb", "реалистичная, 1.7М вершин —_decimate"),
   ("50cef26436b949198ab80e0664de15d4", None),
   ("89bab7f26bc7418d96beb3ac0059f607", "low-poly с подарками"),
 ]),
 ("50. Пихта/ель HQ скан (замена fir_pack)", [
   ("32e73f7c100e44768370b12bff737d34", "Black spruce HD серия 10/38"),
   ("facebfa5baf84c4aafc1141745570714", "Norway spruce HD 23/43"),
   ("1f013f11a5e6499f8285e770adf0e1c5", None),
   ("f5ad948275cd4d13ba3ce2040b72ed47", "валежник — сосновое бревно скан"),
 ]),
 ("51. Сосульки", [
   ("79897b4d55654eac8347913f0bacfb73", None),
   ("60dd039b51d1453cb60c46f5dbdad673", "стилизованные"),
   ("4d2271f8bf7f400e9a5c8f10812a32de", "low-poly (945 вершин)"),
 ]),
 ("52. Снегопад/сугроб", [
   ("c321711a643744e0a5ccd57f25c22de5", "скан сугроба"),
   ("440a504e5a7a4c108b66b9c864f822e5", None),
   ("c2e6a4a17404428aa1a4817c5c84f5ea", "low-poly сугроб"),
   ("ec1bd62ca9c64d65960e48d36bb91cfe", "каменистый сугроб"),
 ]),
]),
]

REPORT_D = [
("D. ПРИРОДА (не-деревья)", [
 ("53. Камень скан", [
   ("70b586d54a1e46ab9398f25369a39df3", None),
   ("e37252871af442e2aeb3571d1d11e65a", "скала со снегом — идеально для зимы"),
   ("d1f2ce6f71aa4c19adbdc541cc888194", None),
   ("112533f65f3d4848ae14d18ed59f0db2", None),
 ]),
 ("54. Пень", [
   ("b968b5dc462148989cb87b072885da85", None),
   ("e5317637f57d48b6ba0668cc7c074498", None),
   ("d2e2aa802ca24a21806a122fcbff43da", "мшистый пень"),
   ("0563fd3f162a437b8a5bf72986ca35cd", "зимний пень"),
 ]),
 ("55. Ветвистый валежник", [
   ("f5ad948275cd4d13ba3ce2040b72ed47", "сосновый ствол скан"),
   ("eca72dd7e85941eb8ecb9907df8aa560", "сосновый ствол скан 01"),
   ("ee0fbd88730e40fa8ea1a2cbc314f50f", "ветки+костёр"),
   ("fb210972a50049c48229e67d04d66995", "сухое дерево low-poly"),
 ]),
 ("56. Мох", [
   ("d94fd04477a24410bf4d1b10fdc87393", "камень+мох+вода"),
   ("2c0386dd36124ad78f37dbf6432eac21", None),
   ("73f130b555d64befb727a6a89047de4d", "мох 8K"),
   ("8b5699d30035485c9564035bb4458a91", "мох 2K — легче"),
 ]),
 ("57. Гриб (мухомор)", [
   ("8b804eac1165473fbf80a57caf82b8cb", None),
   ("e5964d20519f41afba07e01cf1aa96a4", None),
   ("fc4ad155dc954025886425388f714135", None),
 ]),
 ("58. Трава зимняя", [
   ("24cd15da71ca4cdcb18956c2682bda34", "заснеженный куст"),
   ("ee0fbd88730e40fa8ea1a2cbc314f50f", "сухие ветки/трава"),
   ("824b124215fe4e459b895c9a5ff6f5a5", "зимние деревья пак (доп.)"),
 ]),
]),
]

REPORT_E = [
("E. ЭФФЕКТЫ/ПРОЧЕЕ", [
 ("59. Облака объёмные (низкий приоритет)", [
   ("3a76eb255e3c4c0199bbfedb2b54342f", None),
   ("27897026b0a24dfe992ca761a4029d01", None),
   ("d66393c994384070884313edb21548ea", None),
 ]),
 ("60. Луна HQ", [
   ("9cba77b1cfa1404aa39ac09aba6e68f1", "87К вершин, 32МБ"),
   ("e9b23b2b9f994874a0eac524e4e71894", "настраиваемый поли-count"),
 ]),
 ("61. Як/поезд пассажирский", [
   ("42875c098c33456b84bcfcdc4c7f1c58", None),
   ("2166fbecc064479fa5a3e07c36a36af1", None),
   ("2536d4a9e65c4af3bc65d5feed9a2dbf", "цистерна"),
   ("8684b9b136a5410ca802bb9700ecfb13", "советский бронепоезд"),
 ]),
]),
]

# placeholders that must be resolved or dropped
BAD = {"30198v", "85f...  ", "553lk", "118lk", "181lk", "151lk", "209lk", "4610v",
       "c25d4f2c91d345d6970bc5c1772bc1ec", "4e59076214e24b4a979e88d94bc627fc"}

def emit(blocks):
    for title, cats in blocks:
        print(f"\n### {title}")
        for cat, models in cats:
            print(f"\n{cat}:")
            for uid, note in models:
                if uid in BAD:
                    if uid == "c25d4f2c91d345d6970bc5c1772bc1ec":
                        continue  # bandage listed in C30
                    print("   !! UNRESOLVED PLACEHOLDER:", uid)
                    continue
                try:
                    print("  - " + line(uid, note))
                except KeyError:
                    print(f"   !! UID NOT IN POOL: {uid}")

if __name__ == "__main__":
    emit(REPORT)
    emit(REPORT_C)
    emit(REPORT_D)
    emit(REPORT_E)
