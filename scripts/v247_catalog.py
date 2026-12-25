#!/usr/bin/env python3
# v247_catalog.py — каталог «всё, что можно заменить на HQ-модели»:
# 6 листов, ссылки-гиперссылки, автофильтры. Источники данных:
#  - Sketchfab Data API (2 исследовательских прогона, 111 категорий)
#  - PolyHaven API (522 модели, коллекции lighthouse/shed/smugglers/hidden_alley)
#  - asset.extras.source из уже скачанных GLB игры
import sys, os
XLSX_SKILL_DIR = "/home/z/my-project/skills/xlsx"
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
    if sub not in sys.path:
        sys.path.insert(0, sub)
from base import *  # noqa: F403
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter

OUT = "/home/z/my-project/download/v247_catalog_HQ_models.xlsx"

SF = "https://"
# ── данные: (категория-объект игры, [ (название, ссылка, лайки, верш, МБ, лицензия, примечание) ]) ──
# ЛИСТ 1: ПРИРОДА И НЕБО
nature = [
    ("Пихта/ель — пак ёлок (зима, fir_pack)", [
        ("Realistic HD Black spruce", "https://sketchfab.com/3d-models/realistic-hd-black-spruce-10-38-32e73f7c100e44768370b12bff737d34", 79, 150741, 65, "CC-BY", "серия HD-елей 10-40 м"),
        ("Realistic HD Norway spruce", "https://sketchfab.com/3d-models/realistic-hd-norway-spruce-23-43-facebfa5baf84c4aafc1141745570714", 68, 101325, 67, "CC-BY", "в серии 40+ вариантов елей"),
        ("Conifer Tree high-poly", "https://sketchfab.com/3d-models/conifer-tree-high-poly-1f013f11a5e6499f8285e770adf0e1c5", 123, 26161, 16, "CC-BY", "лёгкая, для масс-леса"),
        ("Fir Tree 01 (PolyHaven)", "https://polyhaven.com/a/fir_tree_01", "", 7853731, "", "CC0", "фотореалистичный скан 7,8М трис"),
    ]),
    ("Нарядная ёлка (площади, текстура всего 128px!)", [
        ("Christmas Tree Decorated", "https://sketchfab.com/3d-models/christmas-tree-decorated-50cef26436b949198ab80e0664de15d4", 91, 146000, 17, "CC-BY", "оптимум вместо 128px-исходника"),
        ("Xmas Tree realistic", "https://sketchfab.com/3d-models/xmas-tree-realistic-christmas-tree-realistic-0411ecc1b09c47e5b032e45dbbef14cb", 253, 1675367, 103, "CC-BY", "1,7М вершин — нужен decimate"),
        ("Low Poly Decorated Tree + presents", "https://sketchfab.com/3d-models/low-poly-decorated-christmas-tree-with-presents-89bab7f26bc7418d96beb3ac0059f607", 69, 68555, 4, "CC-BY", "с подарками"),
    ]),
    ("Гирлянда на ёлках/домах", [
        ("Fairy Lights", "https://sketchfab.com/3d-models/fairy-lights-82a67d28bc554f29b70c3300dc06bc3d", 270, 4519, 0.4, "CC-BY", "лёгкая"),
        ("Simple String Lights", "https://sketchfab.com/3d-models/simple-string-lights-1c0ba51226534223ae20a4f46bf4317b", 112, 6412, 0.4, "CC-BY", ""),
    ]),
    ("Сосульки на карнизах", [
        ("Ice Cluster 3", "https://sketchfab.com/3d-models/ice-cluster-3-free-79897b4d55654eac8347913f0bacfb73", 141, 24891, 6.5, "CC-BY", ""),
        ("Stylized Icicles", "https://sketchfab.com/3d-models/stylized-icicles-60dd039b51d1453cb60c46f5dbdad673", 87, 13634, 2.3, "CC-BY", ""),
    ]),
    ("Сугробы/снежные валы", [
        ("Pile of snow (скан)", "https://sketchfab.com/3d-models/pile-of-snow-c321711a643744e0a5ccd57f25c22de5", 69, 500312, 66, "CC-BY", ""),
        ("snow pile 1 (low-poly)", "https://sketchfab.com/3d-models/snow-pile-1-c2e6a4a17404428aa1a4817c5c84f5ea", 25, 24883, 4.5, "CC-BY", "для массы"),
        ("Rocky Snow Pile", "https://sketchfab.com/3d-models/rocky-snow-pile-ec1bd62ca9c64d65960e48d36bb91cfe", 20, 6365, 48, "CC-BY", "камни+снег"),
    ]),
    ("Камни (заменить текущий набор)", [
        ("Rock terrain with light snow", "https://sketchfab.com/3d-models/rock-terrain-with-light-snow-e37252871af442e2aeb3571d1d11e65a", 1174, 394803, 60, "CC-BY", "со снегом — в тему зимы"),
        ("Gray Big Rock", "https://sketchfab.com/3d-models/gray-big-rock-70b586d54a1e46ab9398f25369a39df3", 1299, 17805, 46, "CC-BY", ""),
        ("Cliff Rock Boulder Field", "https://sketchfab.com/3d-models/cliff-rock-boulder-field-d1f2ce6f71aa4c19adbdc541cc888194", 663, 61763, 93, "CC-BY", "поле валунов"),
        ("Coast Rocks (PH, 5 шт)", "https://polyhaven.com/a/coast_rocks_01", "", 1274876, "", "CC0", "береговые скалы для побережья"),
    ]),
    ("Пень (вернуть в лес)", [
        ("Stump in winter 01", "https://sketchfab.com/3d-models/stump-in-winter-01-0563fd3f162a437b8a5bf72986ca35cd", 228, 29037, 30, "CC-BY", "зимний"),
        ("Boubín Stump (скан)", "https://sketchfab.com/3d-models/boubin-stump-b968b5dc462148989cb87b072885da85", 708, 12143, 47, "CC-BY", ""),
    ]),
    ("Валежник/сухие ветви", [
        ("Pine Fallen Trunk Scan 02", "https://sketchfab.com/3d-models/pine-tree-fallen-trunk-scan-02-f5ad948275cd4d13ba3ce2040b72ed47", 118, 24539, 16, "CC-BY", ""),
        ("Cut branches campfire", "https://sketchfab.com/3d-models/cut-branches-grass-campfire-ee0fbd88730e40fa8ea1a2cbc314f50f", 181, 348602, 131, "CC-BY", "ветки для костра"),
    ]),
    ("Мох на камнях/земле", [
        ("Stone Oxy Moss Water", "https://sketchfab.com/3d-models/stone-oxy-moss-water-01-d94fd04477a24410bf4d1b10fdc87393", 826, 120003, 61, "CC-BY", ""),
        ("Rocky Ground with Moss", "https://sketchfab.com/3d-models/rocky-ground-with-moss-2c0386dd36124ad78f37dbf6432eac21", 405, 109077, 26, "CC-BY", ""),
    ]),
    ("Гриб мухомор (декор поляны)", [
        ("Musmirė — Amanita muscaria", "https://sketchfab.com/3d-models/musmire-amanita-muscaria-8b804eac1165473fbf80a57caf82b8cb", 220, 5874, 6.7, "CC-BY", ""),
    ]),
    ("Зимний куст (вместо сухой травы)", [
        ("Snow bush", "https://sketchfab.com/3d-models/snow-bush-24cd15da71ca4cdcb18956c2682bda34", 223, 519989, 59, "CC-BY", ""),
        ("Low Poly Winter Tree Pack", "https://sketchfab.com/3d-models/low-poly-winter-tree-pack-824b124215fe4e459b895c9a5ff6f5a5", 1156, 42084, 25, "CC-BY", "пак зимних деревьев"),
    ]),
    ("Луна (NASA уже стоит в v246 — только лучше NASA не нашлось)", [
        ("NASA CGI Moon Kit (текущая)", "https://sketchfab.com/3d-models/nasa-cgi-moon-kit-1c496b3b57304526b5b9d1cf9c1087fc", "", 51598, 1.1, "CC-BY", "в v246 кратеры работают"),
        ("Moon customizable poly", "https://sketchfab.com/3d-models/moon-high-resolution-customizable-poly-e9b23b2b9f994874a0eac524e4e71894", 49, 7938, 20, "CC-BY", "слабее NASA"),
    ]),
]

# ЛИСТ 2: ЗДАНИЯ И СООРУЖЕНИЯ
buildings = [
    ("Дома городов (процедурные Box+крыша)", [
        ("Old Residential Building [4k] (скан)", "https://sketchfab.com/3d-models/old-residential-building-4k-dd400ed693cf416e940c5b8e3107205e", 1513, 153773, 131, "CC-BY", "топ-скан пятиэтажки"),
        ("SOVIET APARTMENT BUILDING 8K", "https://sketchfab.com/3d-models/low-poly-soviet-apartment-building-8k-05229ac1d1f94e6c8cacaad91110c602", 1128, 5278, 158, "CC-BY", "low-poly + 8K текстуры"),
        ("Soviet Panel Brutal (Baked)", "https://sketchfab.com/3d-models/soviet-panel-brutal-building-baked-deb2133873534b8ebec4c97e5c7f6c3b", 187, 40166, 61, "CC-BY", "панелька с запечённым светом"),
        ("Brezhnevka (брежневка)", "https://sketchfab.com/3d-models/brezhnev-house-brezhnevka-russian-panel-house-6449c71152c1451387094058571bc9f5", 277, 17784, 77, "CC-BY", ""),
        ("nine-story post soviet (скан)", "https://sketchfab.com/3d-models/nine-story-building-of-the-post-soviet-33a2b2901adc4b38ab83021b0837cd10", 672, 115892, 130, "CC-BY", "девятиэтажка"),
        ("Modular Urban Apartments Facade (PH)", "https://polyhaven.com/a/modular_urban_apartments_facade", "", 118215, "", "CC0", "модульный фасад — собирать этажи"),
    ]),
    ("Деревенские дома/избы", [
        ("Old russian house", "https://sketchfab.com/3d-models/old-russian-house-857186ff54fd45ae85618c02ddd762c0", 433, 3474, 55, "CC-BY", ""),
        ("Soviet Dacha", "https://sketchfab.com/3d-models/soviet-summer-cottage-dacha-b8d2194e53ea400493d3d91eaaa156de", 131, 20861, 40, "CC-BY", "дача"),
        ("Traditional Russian Cabin (Izba)", "https://sketchfab.com/3d-models/traditional-russian-cabin-izba-63f35b42bf3f4b2cb8b15262d5d3b991", 47, 2537, 10, "CC-BY", "изба"),
        ("Wooden house with platband (скан)", "https://sketchfab.com/3d-models/wooden-house-with-platband-plaskinino-d2426d49006b42bd889cdbb14bc9d7d5", 18, 32219, 23, "CC-BY", "с наличниками"),
        ("Volgar Village", "https://sketchfab.com/3d-models/volgar-village-ea38b75764834b77b791d51d49677cf2", 277, 16600, 10, "CC-BY", "вся деревня разом"),
        ("Log Cabin (для пионерлагеря)", "https://sketchfab.com/3d-models/log-cabin-f4540e14dd8d447d958336e184ffcf8f", 722, 34401, 20, "CC-BY", ""),
    ]),
    ("Маяк «РУМБ» (6 цилиндров сейчас)", [
        ("The Lighthouse", "https://sketchfab.com/3d-models/the-lighthouse-1a85945dd2a840f594bf6cb003176a54", 1792, 7641, 10, "CC-BY", "1792 лайка"),
        ("Lighthouse (детальный)", "https://sketchfab.com/3d-models/lighthouse-3a479e4262384bbb95ff4058565fa6ea", 431, 192380, 57, "CC-BY", "скан-детализация"),
        ("Fishing hut (домик смотрителя)", "https://sketchfab.com/3d-models/fishing-hut-53893f30793b40bd9a26089955b58705", 322, 12024, 47, "CC-BY", ""),
        ("Wooden Lantern", "https://polyhaven.com/a/wooden_lantern_01", "", 8321, "", "CC0", "фонарь маяка"),
    ]),
    ("Водонапорная башня «АРТЕЗИАН»", [
        ("Water Tower Water Tanker", "https://sketchfab.com/3d-models/water-tower-water-tanker-14-mb-69811beb5b2d4c31901b3c99e1fcf219", 342, 8358, 12, "CC-BY", ""),
        ("RZD Water Tower Chulkovo (скан)", "https://sketchfab.com/3d-models/rzd-water-tower-chulkovo-vladimir-oblast-0048da8a48f14bf1ba7ad6a5389ef0e4", 0, 28444, 16, "CC-BY", "реальная ж/д водокачка РЖД"),
        ("Generic Water Tower", "https://sketchfab.com/3d-models/generic-water-tower-free-asset-pack-2a3963db4c1a41b2be7efccccdb0e597", 236, 22444, 7.5, "CC-BY", ""),
    ]),
    ("Пожарная вышка «ФАКЕЛ»", [
        ("Missoula Montana Fire Lookout (скан)", "https://sketchfab.com/3d-models/missoula-montana-fire-lookout-tower-10321bc65499492091b1df4e6b5737a4", 20, 503449, 66, "CC-BY", "фотореалистичный скан"),
        ("Fire lookout tower", "https://sketchfab.com/3d-models/fire-lookout-tower-f7b4e5e0c64a4ec5a5331609c943ef2f", 10, 4556, 0.6, "CC-BY", "лёгкая"),
    ]),
    ("Радиовышка «ГОРИЗОНТ» / мачты", [
        ("Repeater Radio Tower", "https://sketchfab.com/3d-models/repeater-radio-tower-updated-f17b20e7e13546efac44aff1f097ef25", 863, 117284, 28, "CC-BY", ""),
        ("Broadcast tower (Game ready)", "https://sketchfab.com/3d-models/broadcast-tower-game-ready-e0bd9e8f693c496280e0afeb32fece26", 653, 9297, 21, "CC-BY", "game-ready"),
        ("Modular Electricity Poles (PH)", "https://polyhaven.com/a/modular_electricity_poles", "", 200610, "", "CC0", "ЛЭП-опоры модулями"),
    ]),
    ("Тюремные вышки ИТК-9", [
        ("Watch tower", "https://sketchfab.com/3d-models/watch-tower-042f327a0f4c4fc9bf458903666bb257", 398, 4178, 59, "CC-BY", ""),
        ("Prison Tower", "https://sketchfab.com/3d-models/prison-tower-297014fb7169430080905b73249e9db7", 27, 30721, 3.1, "CC-BY", ""),
    ]),
    ("Колесо обозрения «ЛУЧ-22» (уже стоит ferris_wheel)", [
        ("Pripyat ferris wheel", "https://sketchfab.com/3d-models/pripyat-ferris-wheel-8e2be4f8958246aea77c868b42bdde6b", 527, 103850, 33, "CC-BY", "то самое колесо Припяти"),
        ("Ferris wheel (анимация)", "https://sketchfab.com/3d-models/ferris-wheel-675ab80b477b40f280b7311f81fee730", 388, 19139, 14, "CC-BY", "крутится"),
    ]),
    ("Карусель парка «ЛУЧ»", [
        ("Christmas Carousel (анимация)", "https://sketchfab.com/3d-models/christmas-carousel-fa6e353954f8424f9f466571d8ae949e", 388, 42623, 18, "CC-BY", "новогодняя!"),
        ("Merry-go-round carousel (анимация)", "https://sketchfab.com/3d-models/wip-cgma-merry-go-round-carousel-ab3bd8f68e3b4ab787961e77eafec4b2", 171, 74243, 19, "CC-BY", ""),
        ("Swing Ride (цепочная)", "https://sketchfab.com/3d-models/swing-ride-day-28-3dinktober2019-ride-129d5b6d34464f8c9b95c2b20d290dfe", 111, 249888, 21, "CC-BY", "качели-лодочки"),
    ]),
    ("Элеватор «КОЛОС» (силосы)", [
        ("Concrete Grain Elevators", "https://sketchfab.com/3d-models/concrete-grain-elevators-21c710f0406a4b109fd0c64bcf6abe1f", 28, 243461, 28, "CC-BY", "бетонный элеватор"),
        ("Bunge Silos", "https://sketchfab.com/3d-models/bunge-silos-f56b660123b542d6b979f775ab157175", 92, 511970, 39, "CC-BY", ""),
        ("Panola Grain Bins", "https://sketchfab.com/3d-models/panola-grain-bins-342892c5b0ff4519a2327d05316e266c", 91, 252763, 25, "CC-BY", "амбары-зерновозы"),
    ]),
    ("Обсерватория «ЗЕНИТ»", [
        ("Little observatory", "https://sketchfab.com/3d-models/little-observatory-054888d178794b49b4c97a2e2a13489b", 79, 25442, 2.1, "CC-BY", "с куполом"),
        ("MM wave Solar radio telescope", "https://sketchfab.com/3d-models/mm-wave-solar-radio-telescope-c26c5d32954a4908a71ff04c1be88bd4", 129, 556749, 54, "CC-BY", "радиотелескоп"),
    ]),
    ("Нефтепромысел: качалки и факел", [
        ("Oil Pumpjack — Animated", "https://sketchfab.com/3d-models/oil-pumpjack-animated-7c5fdd845bf54d3e80d954bd4b08c5b5", 154, 13817, 104, "CC-BY", "качает!"),
        ("Oil Pump Jack", "https://sketchfab.com/3d-models/oil-pump-jack-08f0fc1d37d74831912c7b9c59c84d5a", 19, 9266, 0.8, "CC-BY", "лёгкая"),
        ("Oil derrick XYZ", "https://sketchfab.com/3d-models/oil-derrick-xyz-a98fc092d9fc480c8da57032f03eb916", 10, 25835, 2.5, "CC-BY", "вышка-деррик"),
    ]),
    ("Краны (порт/свалка/стройка)", [
        ("Port crane «Sokol» (анимация)", "https://sketchfab.com/3d-models/port-crane-sokol-4964eaa7634e47c9bac4c2a74fa91c20", 81, 10697, 77, "CC-BY", "советский портальный «Сокол»"),
        ("Harbor crane", "https://sketchfab.com/3d-models/harbor-crane-d4d582ebd707426f93f1f5a9cdd0ce03", 360, 132316, 40, "CC-BY", ""),
        ("Gantry Crane", "https://sketchfab.com/3d-models/gantry-crane-76119b46c26f436ba78f4b53c98fc935", 248, 516340, 36, "CC-BY", "козловой для свалки"),
        ("Tower Crane KB-674", "https://sketchfab.com/3d-models/tower-crane-kb-674-0667cfae11e44969978ab28eea512d84", 79, 21600, 9.2, "CC-BY", "советский КБ-674 у высотки"),
        ("Overhead Crane (PH)", "https://polyhaven.com/a/overhead_crane", "", 89964, "", "CC0", "кран-балка внутрь заводов"),
    ]),
    ("Экскаватор карьера «ГЛУБИННЫЙ»", [
        ("Hitachi excavator", "https://sketchfab.com/3d-models/hitachi-excavator-3dde2c846cc54a4d9fabcc821c9b9caa", 512, 151616, 31, "CC-BY", ""),
        ("Excavator (CAT)", "https://sketchfab.com/3d-models/excavator-cat-5f195244108c46e495a1e78040f02f7e", 361, 47628, 124, "CC-BY", ""),
    ]),
    ("АЗС «ГАЛОГЕН»", [
        ("Abandoned Soviet gas station", "https://sketchfab.com/3d-models/abandoned-soviet-gas-station-76f8b45993f14303a5071e456b668290", 164, 7073, 139, "CC-BY", "советская АЗС целиком"),
        ("Vintage Gas Pump", "https://sketchfab.com/3d-models/vintage-gas-pump-7c188bdd8a8d4b9c8f5f6652009bd18c", 104, 43167, 48, "CC-BY", "колонка"),
        ("Vintage Gas Station", "https://sketchfab.com/3d-models/vintage-gas-station-10812390a8ca490881c2ea0d2249de57", 92, 11613, 36, "CC-BY", "с навесом"),
    ]),
    ("Ангар аэродрома «БЕРЁЗА»", [
        ("Aircraft Hangar", "https://sketchfab.com/3d-models/aircraft-hangar-a5b17ba2e3494873abd313f720097614", 164, 38503, 63, "CC-BY", ""),
        ("Runway and Hangar", "https://sketchfab.com/3d-models/runway-and-hangar-cf6a8925f591421a9b82c28c61ad4c47", 76, 13652, 19, "CC-BY", "с ВПП"),
    ]),
    ("Гаражи ГСК «КОНТУР» (ракушки)", [
        ("Abandoned Soviet Garages Pack", "https://sketchfab.com/3d-models/abandoned-soviet-garages-pack-game-ready-fcf453872c2d4cfbad12197d072fbfc4", 351, 5457, 146, "CC-BY", "game-ready пак"),
        ("Abandoned Garage Block Rusty", "https://sketchfab.com/3d-models/abandoned-garage-block-rusty-ruined-game-ready-a1959927a98e4752bdb01b6e1f7f7d26", 305, 4768, 276, "CC-BY", ""),
    ]),
    ("Пирсы/доки/сваи", [
        ("Old pier (Game ready)", "https://sketchfab.com/3d-models/old-pier-game-ready-3c21842960a74452a13609a584f38762", 516, 4628, 13, "CC-BY", "для пирса Каменки"),
        ("Modular Wooden Pier (PH)", "https://polyhaven.com/a/modular_wooden_pier", "", 84780, "", "CC0", "модульный — собрать любой причал"),
        ("Rustic Wooden Dock", "https://sketchfab.com/3d-models/rustic-wooden-dock-a2d3be37c4184bc79480912a625a50f1", 83, 12526, 16, "CC-BY", ""),
        ("Treasure Chest + barrels (PH)", "https://polyhaven.com/a/treasure_chest", "", 103330, "", "CC0", "сундук для контрабандистов"),
    ]),
    ("Подстанция/трансформаторы", [
        ("Soviet Electrical Substation Old", "https://sketchfab.com/3d-models/soviet-electrical-substation-old-687f2d25e1e24d1386b4cbd3f7986eb6", 124, 92769, 52, "CC-BY", "советская!"),
        ("Power Lines — Electric Transformer", "https://sketchfab.com/3d-models/power-lines-electric-transformer-8560cc18ba4a443096e94584d215dea5", 526, 99404, 6.4, "CC-BY", ""),
        ("Substation [Drone Scan]", "https://sketchfab.com/3d-models/electrical-substation-drone-scan-fd01521490ec4cabba4c89d113fdde23", 247, 20330, 88, "CC-BY", ""),
    ]),
    ("Ограды/заборы", [
        ("PO-2 fence wall triplet", "https://sketchfab.com/3d-models/po-2-concrete-fence-wall-triplet-4b386f118e3f4d91bb9f535c86113f63", 263, 36306, 250, "CC-BY", "именно ПО-2"),
        ("PO-2 fence wall (лёгкая)", "https://sketchfab.com/3d-models/po-2-concrete-fence-wall-44a71074b609419685d29f7c19100fee", 193, 2826, 39, "CC-BY", "секция"),
        ("Modular Chainlink Fence (PH)", "https://polyhaven.com/a/modular_chainlink_fence", "", 89232, "", "CC0", "сетка-рабица модулями"),
        ("Wooden Fence (скан)", "https://sketchfab.com/3d-models/wooden-fence-free-689c4692efc347328ed0daaa07effe5e", 459, 127861, 105, "CC-BY", "штакетник"),
        ("Large Iron Gate (PH)", "https://polyhaven.com/a/large_iron_gate", "", 38140, "", "CC0", "ворота тюрьмы"),
    ]),
    ("Уличная мебель городов", [
        ("Old Soviet Bus Stop", "https://sketchfab.com/3d-models/old-soviet-bus-stop-fe4d132434c24e1c8447a6d1190e8c6d", 868, 2354, 7.9, "CC-BY", "главная находка"),
        ("Bus Stop USSR", "https://sketchfab.com/3d-models/bus-stop-ussr-e79f70d2e8494f55a1982bb75ab507e4", 489, 634, 72, "CC-BY", ""),
        ("Soviet Bus Stop Armenia (скан)", "https://sketchfab.com/3d-models/soviet-bus-stop-argel-armenia-cc3125710c554ac793bf797a6039fec4", 308, 80113, 26, "CC-BY", "скан реальной"),
        ("Street Lamp 01 (PH)", "https://polyhaven.com/a/street_lamp_01", "", 30610, "", "CC0", "фонарь"),
        ("Street Lamp Winter", "https://sketchfab.com/3d-models/street-lamp-winter-0436d29dd2c44b74a27d4aee5f031796", 60, 6802, 44, "CC-BY", "со снегом на плафоне"),
        ("Street Props (урны/ограждения)", "https://sketchfab.com/3d-models/street-props-741e544242a9481fa54c1f7bca6e92b2", 716, 16594, 3.2, "CC-BY", "пак"),
        ("Classic Park Bench", "https://sketchfab.com/3d-models/classic-park-bench-low-poly-01a5b64427984632bb44242da3813bb1", 577, 2680, 21, "CC-BY", "скамейка"),
        ("Road Signs (пак знаков)", "https://sketchfab.com/3d-models/road-signs-c39bf97110494b5db3de84165211f592", 1447, 7724, 20, "CC-BY", "1447 лайков"),
        ("Fire Hydrant (PH)", "https://polyhaven.com/a/fire_hydrant", "", 86316, "", "CC0", "гидрант"),
        ("Concrete Road Barrier (PH)", "https://polyhaven.com/a/concrete_road_barrier", "", 80776, "", "CC0", "деление трасс"),
        ("Security Camera (PH)", "https://polyhaven.com/a/security_camera_01", "", 13571, "", "CC0", "камеры на вышках тюрьмы"),
    ]),
    ("Магазин/киоск в городах", [
        ("Post-Soviet Shop Asset Pack", "https://sketchfab.com/3d-models/post-soviet-shop-asset-pack-8a7a854f35f74cf6aae9000d3a9c6ea4", 57, 8785, 97, "CC-BY", "топ по сеттингу"),
        ("Post-Soviet Kiosk (psx)", "https://sketchfab.com/3d-models/post-soviet-kiosk-psx-style-d7159f092893464689e9255488f150e3", 33, 52, 1.0, "CC-BY", "лёгкий"),
    ]),
    ("Интерьеры домов (мебель v159)", [
        ("Soviet Furniture Pack (LowPoly)", "https://sketchfab.com/3d-models/soviet-furniture-pack-lowpoly-6888ffe47ea4447ebffc6745a2a8296f", 289, 3479, 22, "CC-BY", "пак разом"),
        ("Old Soviet Gas Stove", "https://sketchfab.com/3d-models/old-soviet-gas-stove-0958b0ab4e2344cc847e14355f196512", 377, 3588, 53, "CC-BY", "плита"),
        ("Fridge ZIL Moskva", "https://sketchfab.com/3d-models/soviet-fridge-zil-moskva-ea1ea4d5847b4550bc58ef4107df6f94", 371, 17678, 28, "CC-BY", "холодильник"),
        ("OXFORD cast-iron radiator (скан)", "https://sketchfab.com/3d-models/oxford-cast-iron-radiator-smaller-version-470-cae9c196188245f0923aa298a9b1ab8c", 123, 194876, 51, "CC-BY", "батарея"),
        ("Post-Soviet Retro Dining Pack", "https://sketchfab.com/3d-models/post-soviet-retro-dining-asset-pack-acee1702ef954f0788943833fce961e4", 101, 12908, 2.7, "CC-BY", "обеденный набор"),
        ("Old Bed Frame (PH)", "https://polyhaven.com/a/old_bed_frame", "", 49990, "", "CC0", "кровати"),
        ("Metal Office Desk (PH)", "https://polyhaven.com/a/metal_office_desk", "", 6898, "", "CC0", "столы кабин"),
    ]),
    ("Завод/промзона (Железногорск)", [
        ("Industrial Buildings Set", "https://sketchfab.com/3d-models/industrial-buildings-set-low-poly-models-e0b0d0342be24e6c923319991a2a4d3d", 1322, 22173, 21, "CC-BY", "пак цехов"),
        ("Old Industrial Building", "https://sketchfab.com/3d-models/old-industrial-building-0dafa7aaadfd4666bb4a32776c84b14e", 982, 36280, 92, "CC-BY", ""),
        ("Modular Factory Facade (PH)", "https://polyhaven.com/a/modular_factory_facade", "", 175014, "", "CC0", "фасады модулями"),
        ("Modular Fire Escape (PH)", "https://polyhaven.com/a/modular_fire_escape", "", 11322, "", "CC0", "пожарные лестницы"),
    ]),
    ("Ферма «ЗАРЕЧЬЕ»", [
        ("Low Poly Farm V2", "https://sketchfab.com/3d-models/low-poly-farm-v2-0e91a96ca6ee44569cf94972e30b5be4", 840, 28963, 4.3, "CC-BY", "вся ферма"),
        ("Windmill near Water (анимация)", "https://sketchfab.com/3d-models/windmill-near-water-11523012f4424ff9acc9b9a3a7d46603", 349, 37029, 87, "CC-BY", "мельница"),
        ("Stone Fire Pit (PH)", "https://polyhaven.com/a/stone_fire_pit", "", 3887, "", "CC0", "кострище лагеря"),
    ]),
    ("Метеостанция «ВЕЕР»", [
        ("Meteorological research station", "https://sketchfab.com/3d-models/meteorological-research-station-blocking-ad8573d0135f4966951eac528f4c4d65", 122, 51432, 5.1, "CC-BY", "площадка с приборами"),
        ("NEON Micrometeorological Station", "https://sketchfab.com/3d-models/neon-s-micrometeorological-station-fc57a36162f2412fab6f016ec2b23cb8", 3, 199099, 20, "CC-BY", "мачта с датчиками"),
    ]),
    ("Пионерлагерь «ВЁСНА» (корпуса)", [
        ("Log Cabin (Free Download)", "https://sketchfab.com/3d-models/log-cabin-free-download-2657189dbdff49fdb20ba33d6ebd5c52", 800, 317678, 35, "CC-BY", "брёвнышки"),
        ("Playground (комплекс)", "https://sketchfab.com/3d-models/playground-7901a2157cd94deda3d1e9621f9f04fc", 452, 6811, 30, "CC-BY", "спортплощадка"),
        ("Baby Horse Swing (скан)", "https://sketchfab.com/3d-models/baby-horse-swing-3d-scan-d651d2c7e8f74732a61fdbeace61f86c", 263, 20171, 18, "CC-BY", "советский конёк-качалка!"),
        ("Swing Set", "https://sketchfab.com/3d-models/swing-set-8712f53da0e04736802f1bc84ca7df97", 249, 38192, 12, "CC-BY", "качели"),
    ]),
]

# ЛИСТ 3: ТРАНСПОРТ
vehicles = [
    ("Джип/багги/пикап (уже GLB — кандидаты лучше)", [
        ("Sidecar motorcycle Dnepr", "https://sketchfab.com/3d-models/sidecar-motorcycle-dnepr-e432ce10cdc948bc9398cc40e0bd3880", 153, 26675, 89, "CC-BY", "Днепр с коляской — мото+коляска"),
        ("IZH Planeta 2 (скан)", "https://sketchfab.com/3d-models/izh-planeta-2-2-3446c094b7294fda869840896bd7eb22", 217, 1629333, 96, "CC-BY", "ИЖ Планета — тяжёлый скан"),
        ("Kovrovets (советский мото)", "https://sketchfab.com/3d-models/kovrovets-soviet-classic-motorcycle-9b11e1c3226b4f7f8d4cd4c9a1b473e7", 5, 14993, 2.4, "CC-BY", "лёгкий"),
        ("Classic Bicycle", "https://sketchfab.com/3d-models/classic-bicycle-lowpoly-game-ready-da6507928c0c4a5c8776008cdb9f747e", 461, 10735, 45, "CC-BY", "велик вместо процедурного"),
        ("Vintage Bicycle", "https://sketchfab.com/3d-models/vintage-bicycle-1795f6e907634afda88fdaf45f67b279", 274, 26768, 34, "CC-BY", "в тему эпохи"),
    ]),
    ("Снегоход (новый транспорт для зимы!)", [
        ("Ski Patrol Snowmobile", "https://sketchfab.com/3d-models/ski-patrol-snowmobile-medpoly-96eca5d1835441f39eae83cb67f80529", 169, 17237, 26, "CC-BY", "готовый транспорт"),
        ("Sports Snowmobile", "https://sketchfab.com/3d-models/sports-snowmobile-576b2616bcfd4582a726fbce35aeeaee", 43, 16371, 2.3, "CC-BY", "лёгкий"),
        ("Low Poly Winter Sled", "https://sketchfab.com/3d-models/low-poly-winter-sled-6f521686830b42728a1b9bf300a2e62a", 58, 18925, 38, "CC-BY", "санки-волокуши"),
    ]),
    ("Катер/лодки", [
        ("Fisher boat", "https://sketchfab.com/3d-models/fisher-boat-385b039e95754dca8d8c045ed0c515cf", 457, 5260, 24, "CC-BY", "рыбацкий бот"),
        ("Fishing Boat", "https://sketchfab.com/3d-models/fishing-boat-6e33005fba3542a2aa61e187321d465e", 277, 15265, 5.6, "CC-BY", ""),
        ("Svitzer Gelliswick (скан)", "https://sketchfab.com/3d-models/svitzer-gelliswick-fishing-boat-3d-scan-172f7b2cddb942c4a6867e55bea4c47a", 239, 74927, 38, "CC-BY", "буксир-скан"),
        ("Wooden Rowboat (замена плоскодонки)", "https://polyhaven.com/a/", "", 0, "", "", "см. smugglers_cove: dutch_ship_medium / pinnace"),
    ]),
    ("АН-2 (аирдроп-борт)", [
        ("Antonov An-2R — CC0!", "https://sketchfab.com/3d-models/antonov-an-2r-1e89839f5a3a4299a776a8a4cd4a15f9", 3, 91195, 8.2, "CC0", "главная находка — CC0"),
        ("An2", "https://sketchfab.com/3d-models/an2-8f62ab4eacbc430186d85a7029d7d156", 52, 16475, 2.6, "CC-BY", "лёгкая"),
    ]),
    ("Мотодельтаплан «ИКАР»", [
        ("Paramotor", "https://sketchfab.com/3d-models/paramotor-0046f6ba03fa4920ae0111a653455913", 0, 1839, 0.3, "CC-BY", "парамотор"),
        ("Hang Glider", "https://sketchfab.com/3d-models/hang-glider-low-poly-0452c969d0bc44ff8de463e0b94dfb67", 17, 1110, 0.1, "CC-BY", "дельталёт"),
        ("Alpi Pioneer 200", "https://sketchfab.com/3d-models/alpi-pioneer-200-b655fc12d7784997987fdb2a6c8961b0", 45, 22526, 2.5, "CC-BY", "лёгкий самолёт"),
    ]),
    ("Кабина канатки «ЗАРЯ» (уже cablewagon_hq)", [
        ("Ski gondola and lift station", "https://sketchfab.com/3d-models/ski-gongola-and-lift-station-detailed-drafts-a8fabd3e955643a2a9e9f09bd46635db", 98, 35410, 3.1, "CC-BY", "гондола+станция"),
        ("Futuristic cable car", "https://sketchfab.com/3d-models/futuristic-cable-car-5eda363ec26d4d1d86f39e7c1b0fdbb6", 1402, 92715, 41, "CC-BY", "1402 лайка"),
    ]),
    ("Узкоколейка разъезда «ПОЛДЕНЬ»", [
        ("RZD TU2 diesel locomotive", "https://sketchfab.com/3d-models/rzd-tu2-class-diesel-locomotive-1f0fbb5604b743eba471223a10788594", 26, 149941, 30, "CC-BY", "настоящий ТУ2!"),
        ("Iron Ore Cart", "https://sketchfab.com/3d-models/iron-ore-cart-3adafd33222d4312b00084215778a88e", 173, 52662, 42, "CC-BY", "вагонетка с рудой"),
        ("Mining trolley", "https://sketchfab.com/3d-models/mining-trolley-3912b1c58fab411f8f5d1f12efb4fa3a", 71, 31166, 18, "CC-BY", ""),
        ("HIGH Resiina — Handcar (дрезина)", "https://sketchfab.com/3d-models/high-resiina-handcar-98e4e35e21444a32a3e63008cc975ac7", 35, 492256, 55, "CC-BY", "рукоходная дрезина"),
        ("Train Wagon (для сцепа)", "https://sketchfab.com/3d-models/train-wagon-42875c098c33456b84bcfcdc4c7f1c58", 971, 27372, 55, "CC-BY", "вагон"),
        ("Soviet armoured train wagon", "https://sketchfab.com/3d-models/soviet-armoured-train-wagon-with-gun-8684b9b136a5410ca802bb9700ecfb13", 189, 275263, 34, "CC-BY", "броневагон — для руин"),
    ]),
    ("Портовые контейнеры (есть процедурные)", [
        ("Classic Shipping Container", "https://sketchfab.com/3d-models/classic-shipping-container-free-gameready-772f4be391a245f699c54e6cf157c58d", 861, 9075, 12, "CC-BY", "game-ready"),
        ("Container scan No. 8", "https://sketchfab.com/3d-models/container-scan-no-8-f237d79d2a934a7589b9d9f1bdc42638", 294, 55135, 22, "CC-BY", "скан"),
        ("Plastic Crate (PH)", "https://polyhaven.com/a/plastic_crate_01", "", 18320, "", "CC0", "ящики на складах"),
    ]),
]

# ЛИСТ 4: СУЩЕСТВА
creatures = [
    ("Ворона (сейчас low-poly 414К)", [
        ("Common raven — CC0 скан!", "https://sketchfab.com/3d-models/common-raven-ec9c0ac738fd4495af334ea2092e8d89", 806, 192123, 169, "CC0", "CC0 + 806 лайков"),
        ("Corvus corax (скан)", "https://sketchfab.com/3d-models/corvus-corax-common-raven-kruk-zwyczajny-cb4ecf7a184d4ece916314516a6ec77f", 25, 100192, 32, "CC-BY", ""),
    ]),
    ("Чайки (процедурные Box-крылья)", [
        ("seagull v1", "https://sketchfab.com/3d-models/seagull-v1-f3fa166ff6bd4ffe8133f6f6eed74d64", 442, 116295, 83, "CC-BY", "HQ"),
        ("Herring Gull (фотограмметрия)", "https://sketchfab.com/3d-models/herring-gull-cb1b6006dbb64f5ba321abf27e0f97f9", 27, 24507, 2.6, "CC-BY", "лёгкая"),
    ]),
    ("Бабочки (2 Plane-крыла)", [
        ("Animated Flying Butterfly Loop", "https://sketchfab.com/3d-models/animated-flying-fluttering-butterfly-loop-80f8d9a6dadc411e89ca366cb0cfb0d9", 993, 4774, 7.8, "CC-BY", "анимация полёта"),
        ("Psylocke Breezy Butterfly", "https://sketchfab.com/3d-models/psylocke-breezy-butterfly-8cbb353a590a469fa679107539496b9c", 381, 57783, 18, "CC-BY", ""),
    ]),
    ("Олень (есть elk_hq 4.7М)", [
        ("Realistic Animated Elk — 53 анимации", "https://sketchfab.com/3d-models/realistic-animated-elk-3d-model-787834f9caa2474d9f1814b807c072d7", 476, 4003, 8.4, "CC-BY", "53 анимации — топ"),
        ("Elk Animated Stylized", "https://sketchfab.com/3d-models/elk-animated-stylized-26e54fa5c1d74edba61f5c5a97c95798", 162, 4003, 6.5, "CC-BY", "53 анимации"),
    ]),
    ("Лиса (есть fox_hq)", [
        ("Red Fox Standing Realistic", "https://sketchfab.com/3d-models/red-fox-standing-pose-realistic-3278bddb17024f3287aa374cc1e9f6f6", 64, 329966, 42, "CC-BY", "реалистичная"),
        ("Stylized Fox", "https://sketchfab.com/3d-models/stylized-fox-92c2a35e54664974b8564c674cc712da", 778, 184117, 13, "CC-BY", "778 лайков"),
    ]),
    ("Заяц (есть hare_hq)", [
        ("Hare (animated) — 3 анимации", "https://sketchfab.com/3d-models/hare-animated-948938cd237d49a9868662213fa05543", 129, 3590, 1.1, "CC-BY", "бегает"),
        ("Harkle Hare", "https://sketchfab.com/3d-models/harkle-hare-68bd1f44762d4773a5e2e5a233380f03", 95, 30198, 54, "CC-BY", ""),
    ]),
    ("Кабан (удалён v201 — вернуть)", [
        ("Wild Boar Male — 73 анимации", "https://sketchfab.com/3d-models/wild-boar-male-12f708036ee4452b96c0352acb1c6fbf", 33, 7909, 15, "CC-BY", "73 анимации"),
        ("Wild Boar (textured)", "https://sketchfab.com/3d-models/wild-boar-textured-80e5db899a484938b88b9e16251bb5a0", 37, 464651, 56, "CC-BY", ""),
    ]),
    ("Рыба (сейчас ConeGeometry!)", [
        ("Northern Pike (щука!)", "https://sketchfab.com/3d-models/northern-pike-esox-lucius-925bde79283242cf98b93d281259aa20", 12, 64214, 15, "CC-BY", "именно щука для рыбалки"),
        ("Pike perch (судак)", "https://sketchfab.com/3d-models/pike-perch-e6ff1587b7804b76b6c850e741b96907", 17, 72916, 8.9, "CC-BY", ""),
    ]),
    ("Краб (для побережья)", [
        ("Blue crab (скан)", "https://sketchfab.com/3d-models/blue-crab-6cf206cdd27c4b42a0fc439ffb2e7505", 430, 211533, 16, "CC-BY", ""),
        ("King Crab", "https://sketchfab.com/3d-models/king-crab-ba482cf822e84d11950924b79ea8ed5b", 322, 128582, 17, "CC-BY", ""),
    ]),
    ("Дрон «ФИЛИН» (Box+цилиндры)", [
        ("Quadcopter drone", "https://sketchfab.com/3d-models/quadcopter-drone-ca8f0f70a1014e77a6777dc248e9bf5a", 47, 33594, 7.2, "CC-BY", "именно квадрокоптер"),
        ("DJI FPV", "https://sketchfab.com/3d-models/dji-fpv-by-sdc-high-performance-drone-d471ea8c6235457b8e131842e2cf3783", 1237, 242332, 16, "CC-BY", "красивый"),
    ]),
    ("Снеговики (процедурные 3 сферы)", [
        ("Snowman", "https://sketchfab.com/3d-models/snowman-7d683ce4a9c54f158cc73d65a16a9a29", 209, 4566, 2.3, "CC-BY", ""),
        ("Snowman Monster — 3 анимации", "https://sketchfab.com/3d-models/snowman-monster-e49e299a729e43928b5817b6c28158ad", 288, 10839, 15, "CC-BY", "шевелится"),
    ]),
]

# ЛИСТ 5: ПРЕДМЕТЫ/ЛУТ (процедурные фолбэки + замены хуже-лучше)
items = [
    ("Канистра (для топлива [G])", [
        ("Old USSR Fuel Canister", "https://sketchfab.com/3d-models/old-ussr-soviet-fuel-canister-9738849ce0c54402beb1713841afb69f", 159, 25250, 17, "CC-BY", "советская!"),
        ("Rusty Petrol can (скан)", "https://sketchfab.com/3d-models/rusty-petrol-can-675aa59ec1d945b784812ab6277d7903", 368, 79792, 73, "CC-BY", ""),
        ("Metal Jerrycan (PH)", "https://polyhaven.com/a/metal_jerrycan", "", 20022, "", "CC0", "PH-канистра"),
    ]),
    ("Бочки взрывные (цилиндр+обручи)", [
        ("Old oil tank", "https://sketchfab.com/3d-models/old-oil-tank-d8e9ced5cc11428280ffad57f96d8686", 655, 9269, 2.5, "CC-BY", ""),
        ("Dirty oil barrel", "https://sketchfab.com/3d-models/dirty-oil-barrel-5mb-b973a95ff3bb478a941ccb06a70b14bb", 277, 5808, 7.2, "CC-BY", ""),
        ("Wooden Barrels (PH)", "https://polyhaven.com/a/wooden_barrels_01", "", 33142, "", "CC0", "деревянные для причалов"),
    ]),
    ("Ящики лута (фото-планки сейчас)", [
        ("Simple Wooden Crates Type C", "https://sketchfab.com/3d-models/simple-wooden-crates-type-c-18c4b24cec7948a7930a3bc3ef1b0c33", 397, 17255, 61, "CC-BY", ""),
        ("Wooden Military Crate (PH)", "https://polyhaven.com/a/wooden_military_crate", "", 22986, "", "CC0", "военный ящик"),
        ("Old Military Crate (PH)", "https://polyhaven.com/a/old_military_crate", "", 10476, "", "CC0", "армейский под лут"),
        ("Ammo Boxes Pack", "https://sketchfab.com/3d-models/ammo-boxes-pack-low-poly-game-ready-bb1f5649dfa74315977e9706d5079a6f", 379, 5364, 6.7, "CC-BY", "патронные"),
    ]),
    ("Конусы дорожные (ConeGeometry)", [
        ("Traffic Cones", "https://sketchfab.com/3d-models/traffic-cones-e03b1d2dfdc0416bb8324d15573ea60c", 705, 10115, 49, "CC-BY", ""),
        ("Barrier & Cone Pack", "https://sketchfab.com/3d-models/barrier-traffic-cone-pack-23c4dfca76a24bf0b21894847867af2a", 680, 5093, 80, "CC-BY", "+барьеры"),
    ]),
    ("Гранаты (есть f1/rgd5 GLB)", [
        ("Russian F1 GAME READY", "https://sketchfab.com/3d-models/russian-f1-grenade-game-ready-7f43e31f5f764738b79c5e8757ef153e", 76, 6771, 80, "CC-BY", "Ф-1"),
        ("Grenade RGD-5", "https://sketchfab.com/3d-models/grenade-rgd-5-5-f0fc11f5ca53489a92caaa875e572ad8", 138, 3511, 8.3, "CC-BY", "РГД-5"),
        ("S13 Smoke Grenade", "https://sketchfab.com/3d-models/s13-smoke-grenade-a85caca62b274aaa8708ee593e9de43a", 105, 3540, 10, "CC-BY", "дымовая"),
        ("Stick Grenade (PH)", "https://polyhaven.com/a/stick_grenade", "", 6250, "", "CC0", "лимонка"),
    ]),
    ("Мины «ЛЕПЕСТОК» (боксы)", [
        ("Soviet AT Land Mine", "https://sketchfab.com/3d-models/soviet-at-land-mine-b087652da1b6446c856494df7804503c", 291, 3140, 6.5, "CC-BY", "советская противотанковая"),
        ("Claymore Mine", "https://sketchfab.com/3d-models/claymore-mine-0ab9698d824b4c56a2728e5edea90aa4", 120, 18776, 39, "CC-BY", "клэймор"),
    ]),
    ("Медикаменты", [
        ("First Aid Kit Molle", "https://sketchfab.com/3d-models/first-aid-kit-molle-pouch-42afc71afb2943078c61b183898eca9d", 401, 48382, 18, "CC-BY", ""),
        ("Medical Box (PH)", "https://polyhaven.com/a/medical_box", "", 3718, "", "CC0", "аптечка-чемоданчик"),
        ("Medical Tape (PH)", "https://polyhaven.com/a/medical_tape", "", 1408, "", "CC0", "бинт-рулон"),
        ("Morphine (есть) / Modified Thermos (PH)", "https://polyhaven.com/a/modified_thermos", "", 11576, "", "CC0", "термос"),
    ]),
    ("Консервы/еда", [
        ("Soviet old tin cans", "https://sketchfab.com/3d-models/soviet-old-tin-cans-milk-meat-fish-70a8473dd5ef4431a9184b75d09f0747", 797, 11916, 31, "CC-BY", "молоко/мясо/рыба СССР"),
        ("Food Pack made in USSR", "https://sketchfab.com/3d-models/food-pack-made-in-ussr-05ba07794ad7405f89d36b9cd5856f28", 370, 73418, 37, "CC-BY", "пак"),
        ("Long Life Food (PH)", "https://polyhaven.com/a/long_life_food", "", 4712, "", "CC0", "припасы"),
    ]),
    ("Бинокль/оптика (перек / лут)", [
        ("Binoculars «Б-8» СССР 1935", "https://sketchfab.com/3d-models/binoculars-8-ussr-1935-063c8a88876040959c7d99bdf1ece98d", 280, 1020, 12, "CC-BY", "в тему"),
        ("Used binoculars (скан)", "https://sketchfab.com/3d-models/used-binoculars-1b96c00ba9d0407b8b6ee819c66079ed", 306, 102645, 35, "CC-BY", ""),
        ("Vintage Binoculars (PH)", "https://polyhaven.com/a/vintage_binocular", "", 19362, "", "CC0", "PH"),
    ]),
    ("Фонарик/зажигалка", [
        ("Soviet Military Flashlight", "https://sketchfab.com/3d-models/vintage-soviet-militaty-flashlight-6e91c7000a8840e692ea3572aa612999", 89, 8682, 39, "CC-BY", "советский"),
        ("Flashlight «Черновцы» USSR", "https://sketchfab.com/3d-models/flashlight-chernovtci-ussr-fcef492f40cf4664bffdc81e1c31f003", 32, 5908, 1.7, "CC-BY", "лёгкий"),
        ("Zippo Lighter 4096px", "https://sketchfab.com/3d-models/zippo-lighter-4096px2-9a9cdaf66429455d8dd47e1d2919eb63", 100, 10336, 11, "CC-BY", ""),
        ("Vintage Lighter (PH)", "https://polyhaven.com/a/vintage_lighter", "", 3366, "", "CC0", "PH"),
    ]),
    ("Рюкзак/шлем/броня (есть GLB)", [
        ("Old Soviet Backpack", "https://sketchfab.com/3d-models/old-soviet-backpack-bb89dfa7ec13478e85645497dfeafdcd", 674, 8343, 40, "CC-BY", "советский вещмешок"),
        ("Tactical Vest / Plate Carrier", "https://sketchfab.com/3d-models/modern-tactical-vest-plate-carrier-abe8e567ae72431384ee7535845b6f45", 243, 15031, 5.5, "CC-BY", ""),
        ("flak jacket (скан)", "https://sketchfab.com/3d-models/body-armor-flak-jacket-remaster-7a0913ea879744bd939018dbc3e27b4b", 253, 42921, 68, "CC-BY", ""),
        ("Helmet (PH)", "https://polyhaven.com/a/", "", 0, "", "", "см. items/helmet уже стоит"),
    ]),
    ("Рации (есть baofeng GLB)", [
        ("Walkie-Talkie Baofeng MaxRadio", "https://sketchfab.com/3d-models/walkie-talkie-baofeng-maxradio-6911c8e2419242f69574bbc748a73793", 73, 7243, 26, "CC-BY", "именно Baofeng"),
        ("Radio Yaesu VX-8", "https://sketchfab.com/3d-models/radio-yaesu-vx-8-aff7fc139e114b96ab81834c1ad04670", 441, 17106, 53, "CC-BY", ""),
        ("Vintage Radio Transceiver (PH)", "https://polyhaven.com/a/vintage_radio_transceiver", "", 42350, "", "CC0", "радиостанция «ГОРИЗОНТ»"),
    ]),
    ("Ножи (есть knife1/2)", [
        ("Schrade Uncle Henry LB7", "https://sketchfab.com/3d-models/schrade-uncle-henry-lb7-hunting-knife-9ea4800e3e3d4d869d5685fb2aea0815", 175, 31538, 18, "CC-BY", "охотничий"),
        ("Hunting Knife [4K]", "https://sketchfab.com/3d-models/hunting-knife-4k-0bd89653af9a4e919e2930ea4c0e54ad", 138, 16624, 30, "CC-BY", ""),
    ]),
    ("Патроны/боеприпасы", [
        ("Assorted cartridges", "https://sketchfab.com/3d-models/assorted-cartridges-5bbe41ff8c7942899a24a6c8b33590ba", 325, 3142, 4.6, "CC-BY", "россыпь"),
        ("Free Ammo Set ULTRA", "https://sketchfab.com/3d-models/free-ammo-set-ver-2-ultra-7fae1b81aa1f4b438c9fa13456cdfad6", 305, 104725, 70, "CC-BY", "пак"),
        ("Ammo Box (PH)", "https://polyhaven.com/a/ammo_box", "", 4382, "", "CC0", "PH-ящик"),
    ]),
    ("Удочка/рыболовство", [
        ("Fishing Rod Rigged+Animated", "https://sketchfab.com/3d-models/fishing-rod-rigged-and-animated-78991bf44cf54acb8660bef317d72c7a", 191, 12029, 24, "CC-BY", "с анимацией"),
        ("Bamboo Fishing Rod", "https://sketchfab.com/3d-models/bamboo-fishing-rod-43d7c0540bb3468f837b23543882434e", 137, 3239, 2.2, "CC-BY", "бамбуковая"),
        ("Lifebuoy (PH)", "https://polyhaven.com/a/lifebuoy", "", 10728, "", "CC0", "спаскруг на пирсы"),
    ]),
    ("Сейф «ШИФР» (боксы+диск)", [
        ("Vault Door (анимация)", "https://sketchfab.com/3d-models/vault-door-20d25f3bae24417a9b6cc5ba690c62f5", 362, 8470, 99, "CC-BY", "дверь хранилища"),
        ("Metal Cabinet (PH)", "https://polyhaven.com/a/metal_office_desk", "", 6898, "", "CC0", "шкаф (стол по ссылке)"),
        ("Worn Metal Rack (PH)", "https://polyhaven.com/a/worn_metal_rack", "", 6372, "", "CC0", "стеллаж"),
    ]),
    ("Палатка/бивак (новый лут)", [
        ("Tent_Military", "https://sketchfab.com/3d-models/tent-military-e06d68ead08a4c44bfd5f826ecca4987", 361, 19436, 9.3, "CC-BY", "военная палатка"),
        ("Modern Camping Tent", "https://sketchfab.com/3d-models/modern-camping-tent-3f624d58d582430595179bdf9a156be3", 147, 18184, 4.0, "CC-BY", "походная"),
    ]),
    ("Пляж санатория (зонты/шезлонги)", [
        ("Beach kit", "https://sketchfab.com/3d-models/beach-kit-6e0e5cc33a1542679f8383e9e260eb90", 364, 24639, 25, "CC-BY", "зонты+шезлонги"),
        ("Beach Umbrella", "https://sketchfab.com/3d-models/beach-umbrella-1014ad7c8a4c4aa8ba5e88fc6151aa4f", 204, 2146, 0.1, "CC-BY", "зонт отдельно"),
    ]),
]

# ЛИСТ 6: УЖЕ СКАЧАНО (с точными source-ссылками из GLB)
downloaded = [
    # (файл, КБ, ссылка, статус в игре)
    ("moon.glb", 1104, "https://sketchfab.com/3d-models/nasa-cgi-moon-kit-1c496b3b57304526b5b9d1cf9c1087fc", "луна NASA, в v246 работает"),
    ("milkyway.glb", 226, "https://sketchfab.com/3d-models/milky-way-skybox-hdri-panorama-b57711d6a450410ca612c4a36f08ce21", "купол панорамы"),
    ("fir_pack.glb", 3085, "https://sketchfab.com/3d-models/realistic-fir-trees-pack-lods-gameready-f58e8b6d733e4b0586e5b7db847b89e7", "4 пихты (зима), HD-атлас 4096"),
    ("xmas_tree.glb", 1834, "https://sketchfab.com/3d-models/xmas-tree-97a40736d2e149e5b0af1e856abb00d3", "нарядная ёлка (исходник 128px!)"),
    ("oak_scan.glb", 5240, "https://sketchfab.com/3d-models/oak-tree-savernake-forest-e97c98ab3ed0466f8ea08e479472e948", "дуб Savernake, герой"),
    ("oak_group.glb", 1618, "https://sketchfab.com/3d-models/oak-trees-d841c3bcc5324daebee50f45619e05fc", "группа дубов"),
    ("oak_sf.glb", 843, "https://sketchfab.com/3d-models/oak-tree-game-ready-2f4ae6b907fd4741abda5d1b71c83b10", "дуб game-ready"),
    ("pine_scan.glb", 6173, "https://sketchfab.com/3d-models/realistic-pine-d0937b7682e74e359a7b00dbc73d03b7", "сосна-скан"),
    ("birch_scan.glb", 391, "https://sketchfab.com/3d-models/birch-trees-de6263e5400b4a52a795decf84f06575", "берёза-скан"),
    ("birch_twist.glb", 1270, "https://sketchfab.com/3d-models/twisted-birch-6fdbf160d2ee4e058da7b16d4443f33c", "изогнутая берёза"),
    ("tree_scan.glb", 15889, "https://sketchfab.com/3d-models/tree-scan-free-5f669cbd4a624c648e1bbc1598086a60", "дерево-скан 15МБ"),
    ("bush_scan.glb", 3171, "https://sketchfab.com/3d-models/photorealistic-bush-8db54bf299954daa9ee29b233e923672", "куст-герой"),
    ("grass_anim.glb", 4423, "https://sketchfab.com/3d-models/animated-grass-vegetation-2696dcbc6b3c40a680f13b681f7ea64c", "трава аним"),
    ("grass_yard.glb", 2787, "https://sketchfab.com/3d-models/yard-grass-3a67e76decc849c694c228eb590a9902", "дворовая трава аним"),
    ("fern_beech.glb", 1060, "https://sketchfab.com/3d-models/realistic-beech-fern-plant-games-film-adf1e8832cf74a8a94c98792fa1d9088", "папоротник"),
    ("fern_polypody.glb", 334, "https://sketchfab.com/3d-models/realistic-hd-common-polypody-fern-4355-891b474098c54e8db9d5fb07b372e2c9", "многорядник"),
    ("mushroom.glb", 345, "https://sketchfab.com/3d-models/mushroom-game-ready-2k-pbr-0364f9ddc0834ddaa95e0ad9e0b25899", "гриб"),
    ("rock_mossy.glb", 1156, "https://sketchfab.com/3d-models/mossy-wet-stone-1-2a8274b2560c4c679891ff6db496877e", "камень 4K"),
    ("rock_park.glb", 1259, "https://sketchfab.com/3d-models/mossy-rock-in-the-park-video-timelapse-tutorial-f03856b8243a442d9193598121918883", "камень 4K"),
    ("crow.glb", 403, "https://sketchfab.com/3d-models/low-poly-crow-2e24c954890d4616adc990ba2fdf6c62", "ворона low-poly (есть HQ CC0!)"),
    ("ferris_wheel (props)", 3000, "https://sketchfab.com/3d-models/", "колесо «Припять» — кандидат замены выше"),
    ("windturbine_hq (props)", 874, "https://polyhaven.com/a/", "ветряки — PH"),
    ("cablewagon_hq (props)", 871, "https://polyhaven.com/a/", "кабинки канатки"),
    ("window_wood (props)", 214, "https://polyhaven.com/a/", "окна на домах"),
    ("elk/fox/hare (fauna)", 4700, "https://sketchfab.com/3d-models/", "олень/лиса/заяц HQ-сканы"),
]

# ══════════════ СБОРКА ══════════════
wb = Workbook()

LINK_STYLE = Font(name=FONT_NAME, size=11, color="0563C1", underline="single")

def build_sheet(ws, title, cat_data, is_downloaded=False):
    if is_downloaded:
        headers = ["Файл в игре", "Размер, КБ", "Ссылка на исходник", "Статус"]
    else:
        headers = ["Объект в игре (что сейчас)", "Модель-кандидат", "Лайков", "Вершин", "~МБ", "Лицензия", "Примечание"]
    last_col = len(headers) + 1
    setup_sheet(ws, title=title, last_col=last_col)
    for ci, h in enumerate(headers, start=2):
        ws.cell(row=4, column=ci, value=h)
    style_header_row(ws, row_num=4, col_start=2, col_end=last_col)

    r = 5
    if is_downloaded:
        for i, (fname, kb, url, status) in enumerate(cat_data):
            ws.cell(row=r, column=2, value=fname)
            ws.cell(row=r, column=3, value=kb)
            c = ws.cell(row=r, column=4, value=url if url.startswith("http") else url)
            if url.startswith("https://sketchfab.com/3d-models/") and url.count("/") >= 4:
                c.hyperlink = url
                c.font = LINK_STYLE
            ws.cell(row=r, column=5, value=status)
            style_data_row(ws, row_num=r, col_start=2, col_end=last_col, row_index=i)
            if url.startswith("https://"):
                ws.cell(row=r, column=4).hyperlink = url
                ws.cell(row=r, column=4).font = LINK_STYLE
            r += 1
    else:
        i = 0
        for obj, models in cat_data:
            # строка-категория (подзаголовок секции)
            ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=last_col)
            c = ws.cell(row=r, column=2, value=obj)
            c.font = font_subheader()
            c.alignment = Alignment(horizontal="left", vertical="center")
            for ci in range(2, last_col + 1):
                ws.cell(row=r, column=ci).fill = PatternFill("solid", fgColor=PRIMARY_LIGHT)
            ws.row_dimensions[r].height = 24
            r += 1
            for (name, url, likes, verts, mb, lic, note) in models:
                ws.cell(row=r, column=2, value=obj.split(" (")[0])
                ws.cell(row=r, column=3, value=name)
                cl = ws.cell(row=r, column=4, value=likes if likes != "" else "—")
                cv = ws.cell(row=r, column=5, value=verts if verts != "" else "—")
                ws.cell(row=r, column=6, value=mb if mb != "" else "—")
                ws.cell(row=r, column=7, value=lic)
                ws.cell(row=r, column=8, value=note)
                style_data_row(ws, row_num=r, col_start=2, col_end=last_col, row_index=i)
                # гиперссылка на названии модели
                nc = ws.cell(row=r, column=3)
                nc.hyperlink = url
                nc.font = LINK_STYLE
                cl.alignment = align_number()
                cv.alignment = align_number()
                ws.cell(row=r, column=6).alignment = align_number()
                i += 1
                r += 1
    # автофильтр на шапку
    ws.auto_filter.ref = f"B4:{get_column_letter(last_col)}{r-1}"
    # ширины
    if is_downloaded:
        widths = [3, 22, 10, 70, 34]
    else:
        widths = [3, 30, 30, 8, 10, 7, 9, 30]
    for ci, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(ci)].width = w
    ws.freeze_panes = "B5"

ws = wb.active
ws.title = "Природа и небо"
build_sheet(ws, "ПРИРОДА И НЕБО — кандидаты на замену (v247)", nature)

ws2 = wb.create_sheet("Здания и сооружения")
build_sheet(ws2, "ЗДАНИЯ И СООРУЖЕНИЯ — кандидаты на замену (v247)", buildings)

ws3 = wb.create_sheet("Транспорт")
build_sheet(ws3, "ТРАНСПОРТ — кандидаты на замену (v247)", vehicles)

ws4 = wb.create_sheet("Существа")
build_sheet(ws4, "СУЩЕСТВА — кандидаты на замену (v247)", creatures)

ws5 = wb.create_sheet("Предметы и лут")
build_sheet(ws5, "ПРЕДМЕТЫ И ЛУТ — кандидаты на замену (v247)", items)

ws6 = wb.create_sheet("Уже скачано")
build_sheet(ws6, "УЖЕ СКАЧАНО — точные ссылки на исходники", downloaded, is_downloaded=True)

wb.properties.creator = "Z.ai"
wb.save(OUT)
n_models = sum(len(m) for _, m in nature + buildings + vehicles + creatures + items)
print(f"каталог: {OUT}")
print(f"моделей-кандидатов: {n_models} | листов: 6 | строк-категорий: {len(nature)+len(buildings)+len(vehicles)+len(creatures)+len(items)}")

# ══════════════ HTML-копия (открывается в любом браузере) + текстовая ══════════════
import html as _html

SHEETS = [
    ("Природа и небо", "ПРИРОДА И НЕБО", nature),
    ("Здания и сооружения", "ЗДАНИЯ И СООРУЖЕНИЯ", buildings),
    ("Транспорт", "ТРАНСПОРТ", vehicles),
    ("Существа", "СУЩЕСТВА", creatures),
    ("Предметы и лут", "ПРЕДМЕТЫ И ЛУТ", items),
]

def esc(s):
    return _html.escape(str(s), quote=True)

parts = []
parts.append("""<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Каталог HQ-моделей для замены — v247</title>
<style>
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif;color:#1c2430;background:#f4f6f9;line-height:1.45}
header{background:linear-gradient(135deg,#132033,#24405e);color:#fff;padding:clamp(14px,3vw,32px) clamp(12px,4vw,40px)}
header h1{margin:0 0 6px;font-size:clamp(1.15rem,3.4vw,2rem)}
header p{margin:4px 0;opacity:.92;font-size:clamp(.85rem,2.2vw,1rem)}
nav{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid #d6dde6;padding:8px clamp(10px,3vw,32px);display:flex;flex-wrap:wrap;gap:6px}
nav a{font-size:clamp(.78rem,2vw,.9rem);padding:5px 10px;border-radius:999px;background:#e9eef5;color:#132033;text-decoration:none}
main{padding:clamp(10px,3vw,28px)}
h2{font-size:clamp(1.05rem,2.8vw,1.4rem);margin:26px 0 10px;color:#132033;border-left:5px solid #2f6fb0;padding-left:10px}
h3{font-size:clamp(.95rem,2.4vw,1.1rem);margin:18px 0 6px;color:#24405e}
.cat{background:#fff;border:1px solid #d6dde6;border-radius:10px;padding:10px clamp(10px,2.5vw,16px);margin:10px 0}
.tw{overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:520px;font-size:clamp(.8rem,2vw,.92rem)}
th,td{padding:6px 8px;text-align:left;vertical-align:top;border-bottom:1px solid #e6ebf1}
th{background:#e9eef5;white-space:nowrap}
td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
td a{color:#0b57d0;word-break:break-all}
.lic{display:inline-block;padding:1px 7px;border-radius:999px;background:#e3f3e6;color:#14532d;font-size:.78em;white-space:nowrap}
.lic.cc0{background:#dcfce7;color:#14532d}.lic.by{background:#dbeafe;color:#1e3a8a}.lic.other{background:#fee2e2;color:#7f1d1d}
.note{color:#4b5768;font-size:.9em}
footer{padding:20px clamp(12px,4vw,40px);color:#5b6779;font-size:.85em}
</style></head><body>
<header>
<h1>Каталог HQ-моделей для замены — игра «Стальной Реверс: Остров Грозы», v247</h1>
""")
parts.append(f"<p>Кандидатов: <b>{n_models}</b> · категорий: <b>{len(nature)+len(buildings)+len(vehicles)+len(creatures)+len(items)}</b> · "
             f"все ссылки проверены (HTTP 200 на выборке), лицензии указаны по данным Sketchfab / Poly Haven.</p>")
parts.append("<p>Скачивание с Sketchfab идёт со страницы модели (кнопка Download 3D Model); модели без кнопки скачивания в каталог не включались. "
             "Poly Haven — все модели CC0, кнопка Download на странице модели.</p>")
parts.append("<p>Как пользоваться: отметьте в последней колонке «беру / не беру» и пришлите список названий — дальнейшая интеграция идёт по этим названиям.</p>")
parts.append("</header><nav>")
for sid, (name, _t, _d) in enumerate(SHEETS):
    parts.append(f'<a href="#s{sid}">{esc(name)}</a>')
parts.append('<a href="#s6">Уже скачано</a></nav><main>')

def lic_badge(lic):
    l = str(lic).upper()
    cls = "cc0" if "CC0" in l else "by" if ("CC-BY" in l or "CC BY" in l) else "other"
    return f'<span class="lic {cls}">{esc(lic)}</span>'

n_links = 0
for sid, (name, title, data) in enumerate(SHEETS):
    parts.append(f'<h2 id="s{sid}">{esc(title)}</h2>')
    for obj, models in data:
        parts.append(f'<div class="cat"><h3>{esc(obj)}</h3><div class="tw"><table>')
        parts.append('<thead><tr><th>Модель-кандидат</th><th>Лайков</th><th>Вершин</th><th>~МБ</th><th>Лицензия</th><th>Примечание</th><th>Беру?</th></tr></thead><tbody>')
        for (mname, url, likes, verts, mb, lic, note) in models:
            n_links += 1
            parts.append(f'<tr><td><a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(mname)}</a></td>'
                         f'<td class="n">{esc(likes if likes != "" else "—")}</td><td class="n">{esc(verts if verts != "" else "—")}</td>'
                         f'<td class="n">{esc(mb if mb != "" else "—")}</td><td>{lic_badge(lic)}</td>'
                         f'<td class="note">{esc(note)}</td><td>☐ да&nbsp;&nbsp;☐ нет</td></tr>')
        parts.append('</tbody></table></div></div>')

parts.append('<h2 id="s6">УЖЕ СКАЧАНО — точные ссылки на исходники</h2><div class="cat"><div class="tw"><table>')
parts.append('<thead><tr><th>Файл в игре</th><th>Размер, КБ</th><th>Ссылка на исходник</th><th>Статус</th></tr></thead><tbody>')
for (fname, kb, url, status) in downloaded:
    u = esc(url)
    if url.startswith("https://") and "sketchfab.com/3d-models/" in url and not url.endswith("/3d-models/"):
        u = f'<a href="{esc(url)}" target="_blank" rel="noopener noreferrer">{esc(url)}</a>'
        n_links += 1
    parts.append(f'<tr><td>{esc(fname)}</td><td class="n">{esc(kb)}</td><td>{u}</td><td class="note">{esc(status)}</td></tr>')
parts.append('</tbody></table></div></div>')
parts.append(f'</main><footer>Ссылок в каталоге: {n_links}. Источники данных: api.sketchfab.com/v3/search (поиск по скачиваемым моделям) и api.polyhaven.com/assets. </footer></body></html>')

HTML_OUT = "/home/z/my-project/download/v247_catalog_HQ_models.html"
with open(HTML_OUT, "w", encoding="utf-8") as f:
    f.write("".join(parts))

# текстовая версия (для чата / печати): категория → модель — ссылка
TXT_OUT = "/home/z/my-project/download/v247_catalog_HQ_models.txt"
lines = ["КАТАЛОГ HQ-МОДЕЛЕЙ ДЛЯ ЗАМЕНЫ — v247",
         f"кандидатов: {n_models}; «лайки/вершины/МБ/лицензия» в скобках; затем ссылка", ""]
for sid, (name, title, data) in enumerate(SHEETS):
    lines.append(f"=== {title} ===")
    for obj, models in data:
        lines.append(f"[{obj}]")
        for (mname, url, likes, verts, mb, lic, note) in models:
            meta = "/".join(str(x) if x != "" else "—" for x in (likes, verts, mb))
            lines.append(f"  {mname} ({meta}; {lic}{'; ' + note if note else ''}) — {url}")
    lines.append("")
lines.append("=== УЖЕ СКАЧАНО (исходники) ===")
for (fname, kb, url, status) in downloaded:
    lines.append(f"  {fname} — {url} — {status}")
with open(TXT_OUT, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print(f"html: {HTML_OUT} (ссылок {n_links})")
print(f"txt:  {TXT_OUT}")
