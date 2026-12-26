// ============================================================
// BATTLEGROUND STALNOY: Offline Battle Royale — Game Constants
// Оригинальная игра в жанре battle royale (офлайн, с ботами)
// ============================================================

/** v210: единый источник версии игры. Меняется ЗДЕСЬ, виден в
 * меню (MainMenu) и паспорте релиза. До этого в MainMenu был
 * жёсткий «v16.0 ЗАПРАВКА», протухший после ~200 релизов. */
export const GAME_VERSION = 'v283 «БЕЗ РУК И РАЗНОТРАВЬЕ»'

export type AmmoType = '9mm' | '45acp' | '556' | '545' | '762' | '12g' | '300mag' | '939' | 'rocket' | 'bolt' | 'flare'
export type WeaponClass = 'melee' | 'pistol' | 'smg' | 'ar' | 'lmg' | 'sniper' | 'shotgun' | 'dmr' | 'launcher' | 'binocular' | 'crossbow' | 'flare'
export type FireMode = 'single' | 'auto' | 'bolt'
export type LootTier = 'common' | 'mid' | 'military'
export type ThrowableKind = 'grenade' | 'smoke' | 'molotov' | 'flash'

export interface WeaponDef {
  id: string
  name: string
  cls: WeaponClass
  ammo: AmmoType | null
  damage: number          // урон в тело (без брони)
  headMul: number         // множитель хедшота
  rof: number             // сек между выстрелами
  magSize: number
  reloadTime: number      // сек
  bulletSpeed: number     // м/с (визуальная скорость трассера)
  pellets?: number        // для дробовика
  adsZoom: number         // множитель FOV при прицеливании
  spread: number          // базовый разброс (рад)
  recoil: number          // вертикальный подброс (рад)
  range: number           // эффективная дальность урона (м)
  tier: LootTier
  scoped?: boolean        // снайперская сетка при ADS
  silenced?: boolean      // интегрированный глушитель (ВСС)
}

// Оружие — оригинальные названия, баланс близок к жанру
export const WEAPONS: Record<string, WeaponDef> = {
  fists: {
    id: 'fists', name: 'КУЛАКИ', cls: 'melee', ammo: null,
    damage: 18, headMul: 1.5, rof: 0.45, magSize: 0, reloadTime: 0,
    bulletSpeed: 0, adsZoom: 1, spread: 0, recoil: 0, range: 2.2, tier: 'common',
  },
  p92: {
    id: 'p92', name: 'П-92', cls: 'pistol', ammo: '9mm',
    damage: 33, headMul: 2.2, rof: 0.16, magSize: 15, reloadTime: 2.2,
    bulletSpeed: 380, adsZoom: 1.35, spread: 0.012, recoil: 0.012, range: 50, tier: 'common',
  },
  uzi: {
    id: 'uzi', name: 'УЗИ-9', cls: 'smg', ammo: '9mm',
    damage: 24, headMul: 2.0, rof: 0.048, magSize: 25, reloadTime: 3.0,
    bulletSpeed: 350, adsZoom: 1.35, spread: 0.03, recoil: 0.008, range: 65, tier: 'common',
  },
  ump: {
    id: 'ump', name: 'УМП-45', cls: 'smg', ammo: '45acp',
    damage: 37, headMul: 2.0, rof: 0.092, magSize: 25, reloadTime: 3.1,
    bulletSpeed: 400, adsZoom: 1.5, spread: 0.02, recoil: 0.009, range: 90, tier: 'mid',
  },
  s686: {
    id: 's686', name: 'С-686', cls: 'shotgun', ammo: '12g',
    damage: 14, headMul: 1.5, rof: 0.28, magSize: 2, reloadTime: 3.4,
    bulletSpeed: 320, pellets: 9, adsZoom: 1.2, spread: 0.045, recoil: 0.03, range: 45, tier: 'common',
  },
  s1897: {
    id: 's1897', name: 'С-1897 «ПОЛЕВОЙ»', cls: 'shotgun', ammo: '12g',
    damage: 15, headMul: 1.5, rof: 0.95, magSize: 5, reloadTime: 3.6,
    bulletSpeed: 330, pellets: 9, adsZoom: 1.25, spread: 0.042, recoil: 0.05, range: 42, tier: 'common',
  },
  voron: {
    id: 'voron', name: '«ВОРОН» .45', cls: 'pistol', ammo: '45acp',
    damage: 55, headMul: 2.2, rof: 0.42, magSize: 7, reloadTime: 2.4,
    bulletSpeed: 360, adsZoom: 1.4, spread: 0.014, recoil: 0.028, range: 62, tier: 'mid',
  },
  // v88 «АРСЕНАЛ ИГРОКА»: МК-23 «СОКОМ» — боевой .45 от игрока
  // (mark_23__animated_free.glb со Sketchfab)
  mk23: {
    id: 'mk23', name: 'МК-23 «СОКОМ»', cls: 'pistol', ammo: '45acp',
    damage: 49, headMul: 2.2, rof: 0.30, magSize: 12, reloadTime: 2.6,
    bulletSpeed: 370, adsZoom: 1.45, spread: 0.011, recoil: 0.022, range: 68, tier: 'common',
  },
  // v93 «АРСЕНАЛ 15»: +6 стволов из FPS-китов игрока
  // (пережаты 1024 q82: 111→23 МБ)
  g17: {
    id: 'g17', name: 'Г-17 «ГАДЮКА»', cls: 'pistol', ammo: '9mm',
    damage: 31, headMul: 2.1, rof: 0.22, magSize: 17, reloadTime: 2.2,
    bulletSpeed: 380, adsZoom: 1.45, spread: 0.010, recoil: 0.016, range: 62, tier: 'common',
  },
  p250: {
    id: 'p250', name: 'П-250 «КОМПАКТ»', cls: 'pistol', ammo: '45acp',
    damage: 41, headMul: 2.2, rof: 0.26, magSize: 13, reloadTime: 2.3,
    bulletSpeed: 360, adsZoom: 1.45, spread: 0.011, recoil: 0.020, range: 60, tier: 'common',
  },
  colt: {
    id: 'colt', name: '«ФРОНТИР» 1873', cls: 'pistol', ammo: '45acp',
    damage: 55, headMul: 2.5, rof: 0.42, magSize: 6, reloadTime: 3.6,
    bulletSpeed: 330, adsZoom: 1.5, spread: 0.012, recoil: 0.034, range: 66, tier: 'common',
  },
  l1a1: {
    id: 'l1a1', name: 'Л-1А1 «ЛЕНКОСТРЕЛ»', cls: 'dmr', ammo: '762',
    damage: 58, headMul: 2.4, rof: 0.42, magSize: 20, reloadTime: 3.2,
    bulletSpeed: 840, adsZoom: 2.2, spread: 0.007, recoil: 0.026, range: 190, tier: 'military',
  },
  scarh: {
    id: 'scarh', name: 'С-17 «ТЯЖЁЛЫЙ КАРАБИН»', cls: 'ar', ammo: '762',
    damage: 44, headMul: 2.2, rof: 0.096, magSize: 20, reloadTime: 2.9,
    bulletSpeed: 700, adsZoom: 1.6, spread: 0.009, recoil: 0.030, range: 110, tier: 'military',
  },
  romero: {
    id: 'romero', name: '«РОМЕО» 12К', cls: 'shotgun', ammo: '12g',
    damage: 13, headMul: 1.9, rof: 0.75, magSize: 5, reloadTime: 3.8,
    bulletSpeed: 330, pellets: 8, adsZoom: 1.3, spread: 0.045, recoil: 0.05, range: 28, tier: 'mid',
  },
  // v16 «ЗАПРАВКА»: револьвер «НАГАД» — тяжёлый пистолет .45,
  // боль в каждом выстреле, но очередь не выдать
  nagant: {
    id: 'nagant', name: 'Р-317 «НАГАД»', cls: 'pistol', ammo: '45acp',
    damage: 62, headMul: 2.4, rof: 0.5, magSize: 7, reloadTime: 3.4,
    bulletSpeed: 380, adsZoom: 1.45, spread: 0.010, recoil: 0.034, range: 78, tier: 'common',
  },
  // v16 «ЗАПРАВКА»: ПП-19 «БИЗОН» — магазин-барабан на 64 патрона,
  // шквал огня 9мм почти без отдачи
  bizon: {
    id: 'bizon', name: 'ПП-19 «БИЗОН»', cls: 'smg', ammo: '9mm',
    damage: 31, headMul: 2.0, rof: 0.066, magSize: 64, reloadTime: 3.9,
    bulletSpeed: 420, adsZoom: 1.5, spread: 0.015, recoil: 0.006, range: 115, tier: 'mid',
  },
  // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: ФН Р-90 — быстрый ПП с магазином
  // на 50 патронов СВЕРХУ (CC0-пак quaternius Low Poly Animated
  // Guns: клипы Fire/Reload — затвор дёргается, магазин падает)
  p90: {
    id: 'p90', name: 'ФН Р-90', cls: 'smg', ammo: '9mm',
    damage: 26, headMul: 2.0, rof: 0.055, magSize: 50, reloadTime: 3.3,
    bulletSpeed: 440, adsZoom: 1.5, spread: 0.022, recoil: 0.007, range: 110, tier: 'mid',
  },
  m416: {
    id: 'm416', name: 'М-416', cls: 'ar', ammo: '556',
    damage: 40, headMul: 2.3, rof: 0.088, magSize: 30, reloadTime: 2.1,
    bulletSpeed: 880, adsZoom: 1.55, spread: 0.011, recoil: 0.011, range: 250, tier: 'mid',
  },
  // v89 «АРСЕНАЛ 9»: М-16А2 — винтовка игрока (m16_a2 со
  // Sketchfab): медленнее М-416, но дальний бой
  m16a2: {
    id: 'm16a2', name: 'М-16А2', cls: 'ar', ammo: '556',
    damage: 43, headMul: 2.3, rof: 0.099, magSize: 30, reloadTime: 2.4,
    bulletSpeed: 900, adsZoom: 1.55, spread: 0.010, recoil: 0.013, range: 260, tier: 'mid',
  },
  // v89 «АРСЕНАЛ 9»: ШТАЙР АУГ А1 — быстрый автомат с оптикой
  // (steyr_aug_a1 со Sketchfab): магазин потянет 42
  aug: {
    id: 'aug', name: 'АУГ А1', cls: 'ar', ammo: '556',
    damage: 38, headMul: 2.3, rof: 0.075, magSize: 42, reloadTime: 2.6,
    bulletSpeed: 880, adsZoom: 1.7, spread: 0.012, recoil: 0.010, range: 255, tier: 'mid',
  },
  akm: {
    id: 'akm', name: 'АК-М', cls: 'ar', ammo: '762',
    damage: 47, headMul: 2.3, rof: 0.1, magSize: 30, reloadTime: 2.5,
    bulletSpeed: 715, adsZoom: 1.55, spread: 0.016, recoil: 0.017, range: 250, tier: 'mid',
  },
  // v283 «НОВЫЙ АРСЕНАЛ» (6 стволов от юзера, upload/)
  aks74: {
    id: 'aks74', name: 'АКС-74', cls: 'ar', ammo: '545',
    damage: 42, headMul: 2.3, rof: 0.099, magSize: 30, reloadTime: 2.4,
    bulletSpeed: 900, adsZoom: 1.55, spread: 0.014, recoil: 0.014, range: 260, tier: 'mid',
  },
  ak74m: {
    id: 'ak74m', name: 'АК-74М', cls: 'ar', ammo: '545',
    damage: 44, headMul: 2.3, rof: 0.099, magSize: 30, reloadTime: 2.5,
    bulletSpeed: 900, adsZoom: 1.55, spread: 0.013, recoil: 0.013, range: 270, tier: 'mid',
  },
  sv99: {
    id: 'sv99', name: 'СВ-99 «СНАЙПЕР»', cls: 'sniper', ammo: '762',
    damage: 88, headMul: 2.6, rof: 1.3, magSize: 5, reloadTime: 3.8,
    bulletSpeed: 850, adsZoom: 2.8, spread: 0.002, recoil: 0.03, range: 600, tier: 'military',
  },
  tt43: {
    id: 'tt43', name: 'ТТ-43 «ТАКТИК»', cls: 'pistol', ammo: '762',
    damage: 45, headMul: 2.2, rof: 0.19, magSize: 12, reloadTime: 2.3,
    bulletSpeed: 440, adsZoom: 1.4, spread: 0.011, recoil: 0.016, range: 70, tier: 'mid',
  },
  sks: {
    id: 'sks', name: 'СКС-10', cls: 'dmr', ammo: '762',
    damage: 55, headMul: 2.3, rof: 0.35, magSize: 10, reloadTime: 3.5,
    bulletSpeed: 800, adsZoom: 2.6, spread: 0.006, recoil: 0.02, range: 350, tier: 'military',
  },
  kar98: {
    id: 'kar98', name: 'КАР-98', cls: 'sniper', ammo: '762',
    damage: 79, headMul: 2.5, rof: 1.9, magSize: 5, reloadTime: 4.0,
    bulletSpeed: 760, adsZoom: 4.5, spread: 0.001, recoil: 0.03, range: 500, tier: 'military', scoped: true,
  },
  awm: {
    id: 'awm', name: 'АВМ-М «АРКТИКА»', cls: 'sniper', ammo: '300mag',
    damage: 108, headMul: 2.5, rof: 1.85, magSize: 5, reloadTime: 4.6,
    bulletSpeed: 910, adsZoom: 6, spread: 0.0009, recoil: 0.034, range: 600, tier: 'military', scoped: true,
  },
  rpk: {
    id: 'rpk', name: 'РПК-16', cls: 'lmg', ammo: '762',
    damage: 46, headMul: 2.3, rof: 0.092, magSize: 75, reloadTime: 5.4,
    bulletSpeed: 720, adsZoom: 1.6, spread: 0.019, recoil: 0.016, range: 280, tier: 'military',
  },
  vss: {
    id: 'vss', name: 'ВСС «ВИНТОРЕЗ»', cls: 'dmr', ammo: '939',
    damage: 44, headMul: 2.4, rof: 0.14, magSize: 10, reloadTime: 3.2,
    bulletSpeed: 330, adsZoom: 4, spread: 0.005, recoil: 0.008, range: 320, tier: 'military', scoped: true, silenced: true,
  },
  // v22 «ПОЛДЕНЬ»: СВД-63 «ТАЙГА» — самозарядная снайперская винтовка.
  // Ниша между СКС (55, медленный) и КАР-98 (79, болт): урон 66,
  // темп 0.42 с — быстрые повторные выстрелы без перезарядки затвора,
  // магазин 10. ПСО-1 в комплекте. Тир military
  svd: {
    id: 'svd', name: 'СВД-63 «ТАЙГА»', cls: 'sniper', ammo: '762',
    damage: 66, headMul: 2.5, rof: 0.42, magSize: 10, reloadTime: 3.3,
    bulletSpeed: 830, adsZoom: 4.5, spread: 0.0016, recoil: 0.022, range: 460, tier: 'military', scoped: true,
  },
  // v23 «ГОРН»: РПГ-7 — ручной противотанковый гранатомёт.
  // ТОЛЬКО из аирдропа (в лут-таблицах его нет). Настоящая ракета
  // ПГ-7В: 42 м/с, дымный след, взрыв 10 м / 135 урона — сносит
  // укрытия, машины и кэмперов. Перезарядка 3.8 с, шум слышен за 320 м
  rpg7: {
    id: 'rpg7', name: 'РПГ-7 «ГОРН»', cls: 'launcher', ammo: 'rocket',
    damage: 135, headMul: 1, rof: 2.2, magSize: 1, reloadTime: 3.8,
    bulletSpeed: 42, adsZoom: 2.2, spread: 0.006, recoil: 0.055, range: 320, tier: 'military',
  },
  // v24 «ГЛУБИНА»: АС «ВАЛ» — автомат под спецпатрон 9х39.
  // Брат «Винтореза» (DMR 44 урона, темп 0.14): тут темп 0.092 и
  // урон 40 — тихий шквал в ближнем бою. Интегрированный глушитель:
  // выстрел слышен за ~24 м. Магазин 20, стойка под коллиматор/4x
  val: {
    id: 'val', name: 'АС «ВАЛ»', cls: 'ar', ammo: '939',
    damage: 40, headMul: 2.3, rof: 0.092, magSize: 20, reloadTime: 3.0,
    bulletSpeed: 310, adsZoom: 3.2, spread: 0.007, recoil: 0.009, range: 300, tier: 'military', silenced: true,
  },
  // v25 «ЗЕНИТ»: АКС-74У «КСЮХА» — укороченный автомат под 5.45.
  // Компакт: урон 39 (минус от короткого ствола), темп 0.1, но
  // скорость пули/дальность ниже полноразмерных AR (715/200).
  // Разброс чуть выше — газы бьют из короткого ствола. Тир mid:
  // классика «нашёл рано — держишь долго». Складной приклад
  aks74u: {
    id: 'aks74u', name: 'АКС-74У «КСЮХА»', cls: 'ar', ammo: '545',
    damage: 39, headMul: 2.3, rof: 0.1, magSize: 30, reloadTime: 2.4,
    bulletSpeed: 715, adsZoom: 1.5, spread: 0.014, recoil: 0.013, range: 200, tier: 'mid',
  },
  // v26 «СОСНА»: МАЧЕТЕ «ЛЕСНИК» — холодное оружие в слот 4:
  // находитесь без патронов — не беззащитны. Замах медленнее
  // кулаков, но урон 42 и дистанция 3 м (кулаки: 18 / 2.2 м)
  machete: {
    id: 'machete', name: 'МАЧЕТЕ «ЛЕСНИК»', cls: 'melee', ammo: null,
    damage: 42, headMul: 2.0, rof: 0.62, magSize: 0, reloadTime: 0,
    bulletSpeed: 0, adsZoom: 1, spread: 0, recoil: 0, range: 3.0, tier: 'common',
  },
  // v30 «ВЕТЕР»: САЙГА-12К «ВИХРЬ» — полуавтоматический дробовик.
  // Единственный самозарядный дробовик острова: 8 патронов в
  // коробчатом магазине, темп 0.32 с — шквал картечи на ближней
  // дистанции без «переколдовки» помпы. Урон за pellet ниже
  // двустволки (13×9 против 14×9), но темп решает. Тир military.
  // Фирменный лут мастерской ветропарка (верстак, гарантированно)
  saiga12: {
    id: 'saiga12', name: 'САЙГА-12К «ВИХРЬ»', cls: 'shotgun', ammo: '12g',
    damage: 13, headMul: 1.5, rof: 0.32, magSize: 8, reloadTime: 3.8,
    bulletSpeed: 340, pellets: 9, adsZoom: 1.3, spread: 0.048, recoil: 0.036, range: 48, tier: 'military',
  },
  // v31 «ЗАСОВ»: АРБАЛЕТ «ЕГЕРЬ» — тихое охотничье оружие тюрьмы.
  // Один болт в направляющей, перезарядка 2.4 с, урон 72 (хедшот
  // ×2.2 = 158 — валит без шлема). Скорость 62 м/с + гравитация:
  // на 60 м болт опускается на ~4.5 м — стрелять с опережением
  // по высоте. Бесшумный (слышно за 24 м), болты ЗАЛИПАЮТ в
  // стенах/рельефе и ПОДБИРАЮТСЯ обратно — уникальная экономия
  // боезапаса. Тир military (арсенал тюрьмы, редко в военных)
  crossbow: {
    id: 'crossbow', name: 'АРБАЛЕТ «ЕГЕРЬ»', cls: 'crossbow', ammo: 'bolt',
    damage: 72, headMul: 2.2, rof: 1.15, magSize: 1, reloadTime: 2.4,
    bulletSpeed: 62, adsZoom: 1.8, spread: 0.006, recoil: 0.018, range: 120, tier: 'military',
  },
  // v61 «ЗАРНИЦА»: сигнальный пистолет — не боевое, а ТАКТИЧЕСКОЕ
  // оружие: яркая ракета с шлейфом и светом вызывает транспортник
  // со снабжением в точку падения (1 вызов за матч). Попадание
  // горящей звездой жжёт 45. Магазин — 1 патрон, перезарядка —
  // откинуть ствол/вставить патрон (2,6 с)
  flare: {
    id: 'flare', name: 'РСП «ЗАРНИЦА»', cls: 'flare', ammo: 'flare',
    damage: 45, headMul: 1, rof: 2.0, magSize: 1, reloadTime: 2.6,
    bulletSpeed: 68, adsZoom: 1.15, spread: 0.01, recoil: 0.045, range: 40, tier: 'mid',
  },
  // v25 «ЗЕНИТ»: БИНОКЛЬ «ЗЕНИТ-10» — оптика наблюдателя.
  // НЕ стреляет: оружие-«предмет». ПКМ — 9-кратное приближение
  // со «стеклянной» сеткой (как снайперская, но с дальномерной
  // шкалой). Фирменный лут обсерватории «ЗЕНИТ» (гарантированно)
  binoc: {
    id: 'binoc', name: 'БИНОКЛЬ «ЗЕНИТ-10»', cls: 'binocular', ammo: null,
    damage: 0, headMul: 1, rof: 0.5, magSize: 0, reloadTime: 0,
    bulletSpeed: 0, adsZoom: 9, spread: 0, recoil: 0, range: 0, tier: 'mid', scoped: true,
  },
}

export const AMMO_NAMES: Record<AmmoType, string> = {
  '9mm': 'Патроны 9мм', '45acp': 'Патроны .45', '556': 'Патроны 5.56',
  '545': 'Патроны 5.45', '762': 'Патроны 7.62', '12g': 'Патроны 12к', '300mag': 'Патроны .300',
  '939': 'Патроны 9х39 СП-5', 'rocket': 'Ракеты ПГ-7В',
  'bolt': 'Болты для арбалета', // v31 «ЗАСОВ»
  'flare': 'Сигнальные патроны 26,5мм', // v61 «ЗАРНИЦА»
}

export const AMMO_COLORS: Record<AmmoType, number> = {
  '9mm': 0xd9c56a, '45acp': 0xb8a04a, '556': 0x7fb069, '545': 0x74a684, '762': 0xc98247, '12g': 0xa33d3d, '300mag': 0xd06060,
  '939': 0x8a9ac0, 'rocket': 0xd85818,
  'bolt': 0x9a7a4a, // v31 «ЗАСОВ»: болт — древко + сталь
  'flare': 0xff5a30, // v61 «ЗАРНИЦА»: сигнальный — алый корпус
}

// ------------------------------------------------------------
// Модули оружия (обвесы): ставятся на совместимое оружие
// ------------------------------------------------------------
export type AttachId = 'reddot' | 'scope4x' | 'extmag' | 'suppressor' | 'compensator'

export interface AttachDef {
  id: AttachId
  name: string
  short: string        // метка в HUD
  desc: string
  tier: LootTier
  classes: WeaponClass[]  // совместимые классы оружия
}

export const ATTACHMENTS: Record<AttachId, AttachDef> = {
  reddot: {
    id: 'reddot', name: 'Коллиматор «ПОЛЮС»', short: 'КОЛЛИМ',
    desc: 'быстрое прицеливание, меньше разброса в ADS', tier: 'common',
    classes: ['pistol', 'smg', 'ar', 'dmr', 'lmg'],
  },
  scope4x: {
    id: 'scope4x', name: 'Оптика ПСО-4 (4x)', short: '4x',
    desc: 'оптика с увеличением 4x', tier: 'military',
    classes: ['smg', 'ar', 'dmr', 'lmg'],
  },
  extmag: {
    id: 'extmag', name: 'Удлинённый магазин', short: 'МАГ+',
    desc: '+50% ёмкости магазина', tier: 'mid',
    classes: ['pistol', 'smg', 'ar', 'dmr', 'lmg', 'sniper'],
  },
  suppressor: {
    id: 'suppressor', name: 'Глушитель «ТЕНЬ»', short: 'ГЛУШ',
    desc: 'тихий выстрел: вас почти не слышно', tier: 'mid',
    classes: ['pistol', 'smg', 'ar', 'dmr', 'lmg', 'sniper'],
  },
  compensator: {
    id: 'compensator', name: 'Компенсатор', short: 'КОМП',
    desc: '−35% отдачи', tier: 'common',
    classes: ['smg', 'ar', 'dmr', 'lmg', 'sniper'],
  },
}

// ------------------------------------------------------------
// Звания (XP за матчи: убийства, места, выживание)
// ------------------------------------------------------------
export const RANKS: { name: string; xp: number }[] = [
  { name: 'НОВОБРАНЕЦ', xp: 0 },
  { name: 'РЯДОВОЙ', xp: 200 },
  { name: 'ЕФРЕЙТОР', xp: 600 },
  { name: 'МЛ. СЕРЖАНТ', xp: 1200 },
  { name: 'СЕРЖАНТ', xp: 2000 },
  { name: 'СТАРШИНА', xp: 3200 },
  { name: 'ПРАПОРЩИК', xp: 4800 },
  { name: 'ЛЕЙТЕНАНТ', xp: 7000 },
  { name: 'КАПИТАН', xp: 10000 },
  { name: 'МАЙОР', xp: 14000 },
  { name: 'ПОДПОЛКОВНИК', xp: 20000 },
  { name: 'ПОЛКОВНИК', xp: 28000 },
  { name: 'ГЕНЕРАЛ', xp: 40000 },
]

export function rankFor(xp: number): { index: number; name: string; cur: number; next: number | null } {
  let idx = 0
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) idx = i
  const next = idx + 1 < RANKS.length ? RANKS[idx + 1].xp : null
  return { index: idx, name: RANKS[idx].name, cur: RANKS[idx].xp, next }
}

// ------------------------------------------------------------
// Броня и шлемы (уровни 1-3)
// ------------------------------------------------------------
export interface ArmorDef { id: string; name: string; level: 1 | 2 | 3; reduction: number; tier: LootTier }

export const VESTS: ArmorDef[] = [
  { id: 'vest1', name: 'Бронежилет ур.1', level: 1, reduction: 0.30, tier: 'common' },
  { id: 'vest2', name: 'Бронежилет ур.2', level: 2, reduction: 0.40, tier: 'mid' },
  { id: 'vest3', name: 'Бронежилет ур.3', level: 3, reduction: 0.55, tier: 'military' },
]

export const HELMETS: ArmorDef[] = [
  { id: 'helm1', name: 'Шлем ур.1', level: 1, reduction: 0.30, tier: 'common' },
  { id: 'helm2', name: 'Шлем ур.2', level: 2, reduction: 0.40, tier: 'mid' },
  { id: 'helm3', name: 'Шлем ур.3', level: 3, reduction: 0.55, tier: 'military' },
]

// ------------------------------------------------------------
// Лечение и буст (как принято в жанре)
// ------------------------------------------------------------
export interface HealDef {
  id: string; name: string; useTime: number
  kind: 'hp' | 'boost'; value: number; hpCap?: number; color: number
}

export const HEALS: Record<string, HealDef> = {
  bandage: { id: 'bandage', name: 'Бинт', useTime: 4, kind: 'hp', value: 10, hpCap: 75, color: 0xe8e0d0 },
  firstaid: { id: 'firstaid', name: 'Аптечка', useTime: 6, kind: 'hp', value: 75, hpCap: 75, color: 0xd05050 },
  // v249.2 (выбор 65.1 «дополнением, не на замену»): армейская
  // аптечка Molle — лечит как аптечка, но быстрее (профессиональная)
  firstaid_molle: { id: 'firstaid_molle', name: 'Аптечка Molle', useTime: 4, kind: 'hp', value: 75, hpCap: 80, color: 0x5a6b4a },
  medkit: { id: 'medkit', name: 'Медпакет', useTime: 8, kind: 'hp', value: 100, hpCap: 100, color: 0xe04040 },
  energy: { id: 'energy', name: 'Энергетик', useTime: 3, kind: 'boost', value: 40, color: 0xe8a030 },
  painkiller: { id: 'painkiller', name: 'Обезболивающее', useTime: 5, kind: 'boost', value: 60, color: 0xd8b840 },
  // v42 «ФАУНА»: добыча охотника — лечит 55, НЕ спавнится в луте
  // рандомно (в таблицах её нет) — только с оленя/кабана
  meat: { id: 'meat', name: 'Дичь жареная', useTime: 5, kind: 'hp', value: 55, hpCap: 100, color: 0xb05a30 },
  // v46 «РЫБАЛКА»: улов рыбака — лечит 45; в таблицах лута её нет —
  // только с удочки (пирс Каменки / понтоны карьера / пирс санатория)
  fish: { id: 'fish', name: 'Рыба жареная', useTime: 4, kind: 'hp', value: 45, hpCap: 100, color: 0x8aa8b8 },
  // v50 «ГРИБ»: тихая охота — лесные грибы у деревьев и на ГРИБНОЙ
  // ПОЛЯНЕ; в таблицах лута их нет — только сбор с земли (F), трапеза Y
  mushroom: { id: 'mushroom', name: 'Грибы жареные', useTime: 3, kind: 'hp', value: 35, hpCap: 100, color: 0xd8c9a0 },
  // v16: убрана мусорная запись «granate» (kind: boost, value: 0) —
  // она не использовалась, но путала таблицу медикаментов
}

export type HealId = keyof typeof HEALS

// ------------------------------------------------------------
// Синяя зона: фазы (время указано в секундах, ускоренный темп)
// ------------------------------------------------------------
export interface ZonePhase {
  wait: number        // ожидание до начала сжатия
  shrink: number      // длительность сжатия
  radiusMul: number   // во сколько раз уменьшится радиус
  dps: number         // урон в секунду вне зоны
}

export const ZONE_PHASES: ZonePhase[] = [
  // v70 «ЗАПАСКУ» (репорт «сближение зоны с первых секунд»):
  // wait 50 отсчитывался ОТ ПРЫЖКА — спуск съедал 25–35 с, и на
  // земле до первого сужения оставалось 15–25 с. wait 90: после
  // приземления ~60 с на высадку/зачистку/лут, темп фаз 2–8 не тронут
  { wait: 90, shrink: 45, radiusMul: 0.62, dps: 1 },
  { wait: 35, shrink: 40, radiusMul: 0.60, dps: 2 },
  { wait: 30, shrink: 35, radiusMul: 0.55, dps: 4 },
  { wait: 25, shrink: 30, radiusMul: 0.55, dps: 7 },
  { wait: 20, shrink: 25, radiusMul: 0.50, dps: 10 },
  { wait: 15, shrink: 20, radiusMul: 0.50, dps: 14 },
  { wait: 12, shrink: 15, radiusMul: 0.45, dps: 18 },
  { wait: 10, shrink: 10, radiusMul: 0.001, dps: 24 },
]

export const MAP_SIZE = 1600          // мир 1600 x 1600 м
export const ISLAND_RADIUS = 720      // радиус суши
export const MATCH_BOTS = 29          // ботов в матче

// ------------------------------------------------------------
// Имена ботов (оригинальные ники)
// ------------------------------------------------------------
export const BOT_NAMES: string[] = [
  'Волк_77', 'Тень', 'Кобра', 'Гроза_Урал', 'Барсук', 'Сталкер_58', 'Витязь', 'Феникс_9',
  'Рысь', 'Тайга', 'Сокол_Брат', 'Прапор', 'Штурман_Омск', 'Клык', 'Буран', 'Кузьмич',
  'Циклон', 'Скиф_1998', 'Гюрза', 'Альфа_Омега', 'Мамай', 'Ермак_Тобол', 'Полоз', 'Ирбис',
  'Донской', 'Ворон_Мор', 'Тайфун_74', 'Резак', 'Сивуч', 'Хан_Кыл', 'Атаман', 'Вьюга_08',
  'Курсант_303', 'Сормович', 'Пилигрим', 'Легион_Х', 'Мародёр_7', 'Пантера', 'Урал_Батя',
]

// ------------------------------------------------------------
// Настройки сложности ботов
// ------------------------------------------------------------
export interface DifficultyDef {
  id: string; name: string
  aimError: number      // базовая ошибка прицеливания (м на 100м)
  reaction: number      // время реакции (сек)
  aggression: number    // вероятность вступить в бой / преследовать
  fireBurst: number     // длина очереди
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'easy', name: 'НОВОБРАНЕЦ', aimError: 3.2, reaction: 0.9, aggression: 0.45, fireBurst: 3 },
  { id: 'normal', name: 'СОЛДАТ', aimError: 1.8, reaction: 0.55, aggression: 0.65, fireBurst: 5 },
  { id: 'hard', name: 'ВЕТЕРАН', aimError: 0.9, reaction: 0.3, aggression: 0.85, fireBurst: 8 },
]

// ------------------------------------------------------------
// Лут-таблицы по тиру
// ------------------------------------------------------------
export interface LootEntry { kind: 'weapon' | 'ammo' | 'vest' | 'helmet' | 'heal' | 'grenade' | 'smoke' | 'molotov' | 'flash' | 'mine' | 'pnv' | 'attach' | 'drone' | 'fuelcan' | 'prop'; id?: string; weight: number }

export const LOOT_TABLES: Record<LootTier, LootEntry[]> = {
  common: [
    { kind: 'weapon', id: 'p92', weight: 15 },
    { kind: 'weapon', id: 's686', weight: 10 },
    { kind: 'weapon', id: 's1897', weight: 7 },
    { kind: 'weapon', id: 'uzi', weight: 7 },
    { kind: 'weapon', id: 'nagant', weight: 6 },
    { kind: 'weapon', id: 'ump', weight: 5 },
    { kind: 'weapon', id: 'mk23', weight: 5 }, // v88
    { kind: 'weapon', id: 'g17', weight: 5 }, // v93
    { kind: 'weapon', id: 'p250', weight: 5 }, // v93
    { kind: 'weapon', id: 'colt', weight: 3 }, // v93
    { kind: 'weapon', id: 'm16a2', weight: 5 }, // v89
    { kind: 'weapon', id: 'aug', weight: 4 }, // v89
    { kind: 'weapon', id: 'p90', weight: 4 }, // v85 «АНИМИРОВАННЫЕ СТВОЛЫ» (редкий гость common)
    { kind: 'weapon', id: 'akm', weight: 3 },
    { kind: 'weapon', id: 'm416', weight: 3 },
    { kind: 'weapon', id: 'aks74u', weight: 4 }, // v25 «ЗЕНИТ»
    { kind: 'weapon', id: 'machete', weight: 6 }, // v26 «СОСНА»: мачете — оружие отчаяния новичка
    { kind: 'ammo', id: '9mm', weight: 22 },
    { kind: 'ammo', id: '45acp', weight: 8 },
    { kind: 'ammo', id: '12g', weight: 9 },
    { kind: 'ammo', id: '556', weight: 6 },
    { kind: 'ammo', id: '762', weight: 6 },
    // v49 БАГФИКС «бесполезная находка»: АКС-74У спавнился в common
    // (вес 4), а 5,45×39 — ТОЛЬКО в mid/military: найденное в деревне
    // оружие было «холостым» до добычи среднего тира. Подкормка — как
    // у остальных common-стволов (у каждого есть свой патрон в тире)
    { kind: 'ammo', id: '545', weight: 6 }, // v49
    { kind: 'heal', id: 'bandage', weight: 18 },
    { kind: 'heal', id: 'energy', weight: 6 },
    { kind: 'heal', id: 'firstaid', weight: 4 },
    { kind: 'vest', id: 'vest1', weight: 5 },
    { kind: 'helmet', id: 'helm1', weight: 5 },
    { kind: 'grenade', id: 'grenade', weight: 4 },
    { kind: 'smoke', id: 'smoke', weight: 6 },
    { kind: 'molotov', id: 'molotov', weight: 5 },
    { kind: 'flash', id: 'flash', weight: 6 },
    { kind: 'attach', id: 'reddot', weight: 5 },
    { kind: 'attach', id: 'compensator', weight: 5 },
    { kind: 'attach', id: 'extmag', weight: 3 },
    { kind: 'attach', id: 'suppressor', weight: 2 },
    // v230 «28 ПРЕДМЕТОВ» (выбор юзера из каталога v229): бытовая
    // мелочёвка стартового тира — газировка/зиппо/нож-2 (без военки)
    { kind: 'prop', id: 'soda1', weight: 3 },
    { kind: 'prop', id: 'can1', weight: 3 },
    { kind: 'prop', id: 'knife2', weight: 3 },
    { kind: 'prop', id: 'zippo1', weight: 3 },
    { kind: 'prop', id: 'ammo9', weight: 2 },
    { kind: 'prop', id: 'pills1', weight: 2 },
  ],
  mid: [
    { kind: 'weapon', id: 'ump', weight: 11 },
    { kind: 'weapon', id: 'm416', weight: 11 },
    { kind: 'weapon', id: 'akm', weight: 11 },
    { kind: 'weapon', id: 'bizon', weight: 7 },
    { kind: 'weapon', id: 'p90', weight: 6 }, // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»
    { kind: 'weapon', id: 's686', weight: 5 },
    { kind: 'weapon', id: 's1897', weight: 5 },
    { kind: 'weapon', id: 'voron', weight: 5 },
    { kind: 'weapon', id: 'romero', weight: 5 }, // v93
    { kind: 'weapon', id: 'nagant', weight: 4 },
    { kind: 'weapon', id: 'sks', weight: 4 },
    { kind: 'weapon', id: 'kar98', weight: 2 },
    { kind: 'weapon', id: 'vss', weight: 3 },
    { kind: 'weapon', id: 'aks74u', weight: 8 }, // v25 «ЗЕНИТ»
    { kind: 'weapon', id: 'binoc', weight: 4 },  // v25 «ЗЕНИТ»
    { kind: 'weapon', id: 'machete', weight: 3 }, // v26 «СОСНА»
    { kind: 'ammo', id: '9mm', weight: 10 },
    { kind: 'ammo', id: '45acp', weight: 8 },
    { kind: 'ammo', id: '556', weight: 16 },
    { kind: 'ammo', id: '545', weight: 14 }, // v25 «ЗЕНИТ»
    { kind: 'ammo', id: '762', weight: 16 },
    { kind: 'ammo', id: '12g', weight: 4 },
    { kind: 'heal', id: 'bandage', weight: 12 },
    { kind: 'heal', id: 'firstaid', weight: 10 },
    { kind: 'heal', id: 'firstaid_molle', weight: 3 },   // v249.2 (65.1) дополнение
    { kind: 'heal', id: 'energy', weight: 10 },
    { kind: 'heal', id: 'painkiller', weight: 6 },
    { kind: 'vest', id: 'vest1', weight: 5 },
    { kind: 'vest', id: 'vest2', weight: 6 },
    { kind: 'helmet', id: 'helm1', weight: 5 },
    { kind: 'helmet', id: 'helm2', weight: 6 },
    { kind: 'grenade', id: 'grenade', weight: 8 },
    { kind: 'smoke', id: 'smoke', weight: 8 },
    { kind: 'molotov', id: 'molotov', weight: 6 },
    { kind: 'flash', id: 'flash', weight: 7 },
    { kind: 'ammo', id: '939', weight: 6 },
    { kind: 'attach', id: 'reddot', weight: 8 },
    { kind: 'attach', id: 'compensator', weight: 6 },
    { kind: 'attach', id: 'extmag', weight: 8 },
    { kind: 'attach', id: 'suppressor', weight: 6 },
    { kind: 'attach', id: 'scope4x', weight: 4 },
    { kind: 'fuelcan', id: 'fuelcan', weight: 5 }, // v178 «ТОПЛИВО»: канистра у дорог/деревень
    // v230 «28 ПРЕДМЕТОВ» (каталог v229, выбор юзера): гражданские
    // вещи для середины матча — еда/инструменты/снаряжение
    { kind: 'prop', id: 'knife1', weight: 3 }, // нож — как мачете, только в mid
    { kind: 'prop', id: 'soda1', weight: 5 },
    { kind: 'prop', id: 'soda2', weight: 5 },
    { kind: 'prop', id: 'can1', weight: 5 },
    { kind: 'prop', id: 'pacans', weight: 3 },
    { kind: 'prop', id: 'medBottle', weight: 4 },
    { kind: 'prop', id: 'morphine', weight: 3 },
    { kind: 'prop', id: 'firstAidBox', weight: 4 },
    { kind: 'prop', id: 'aidKitAI', weight: 3 },
    { kind: 'prop', id: 'ammo9', weight: 4 },
    { kind: 'prop', id: 'ammo40', weight: 3 },
    { kind: 'prop', id: 'ammoOld', weight: 3 },
    { kind: 'prop', id: 'backpack', weight: 3 },
    { kind: 'prop', id: 'flashlight', weight: 4 },
    { kind: 'prop', id: 'baofeng', weight: 3 },
    { kind: 'prop', id: 'radio2', weight: 2 },
    { kind: 'prop', id: 'compass1', weight: 3 },
    { kind: 'prop', id: 'compass2', weight: 2 },
    { kind: 'prop', id: 'zippo1', weight: 3 },
    { kind: 'prop', id: 'zippo2', weight: 2 },
    { kind: 'prop', id: 'jerrycan1', weight: 3 },
    // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное): 51.1 отдельный
    // советский рюкзак, 50.1 фонарь, 57.0 охотничий нож — дополнения
    { kind: 'prop', id: 'backpack2', weight: 2 },
    { kind: 'prop', id: 'flashlight2', weight: 3 },
    { kind: 'prop', id: 'knife3', weight: 3 },
    // v282: военная палатка — в лут (репорт: «эти я не видел»)
    { kind: 'prop', id: 'tentMil', weight: 2 },
  ],
  military: [
    { kind: 'weapon', id: 'flare', weight: 5 }, // v61 «ЗАРНИЦА»: тактическая вызывная ракета
    { kind: 'ammo', id: 'flare', weight: 4 },  // v61: патроны к ней
    { kind: 'drone', id: 'drone', weight: 3 }, // v63 «ФИЛИН»: разведывательный квадрокоптер
    { kind: 'fuelcan', id: 'fuelcan', weight: 2 }, // v178 «ТОПЛИВО»: канистра в военных ящиках
    { kind: 'weapon', id: 'm416', weight: 16 },
    { kind: 'weapon', id: 'akm', weight: 14 },
    { kind: 'weapon', id: 'aks74', weight: 10 },   // v283
    { kind: 'weapon', id: 'ak74m', weight: 9 },    // v283
    { kind: 'weapon', id: 'sv99', weight: 4 },     // v283
    { kind: 'weapon', id: 'tt43', weight: 6 },     // v283
    { kind: 'weapon', id: 'bizon', weight: 9 },
    { kind: 'weapon', id: 'sks', weight: 10 },
    { kind: 'weapon', id: 'kar98', weight: 9 },
    { kind: 'weapon', id: 'svd', weight: 8 },
    { kind: 'weapon', id: 'awm', weight: 3 },
    { kind: 'weapon', id: 'rpk', weight: 5 },
    { kind: 'weapon', id: 'vss', weight: 6 },
    { kind: 'weapon', id: 'val', weight: 7 }, // v24 «ГЛУБИНА»
    { kind: 'weapon', id: 'ump', weight: 6 },
    { kind: 'weapon', id: 'l1a1', weight: 6 }, // v93
    { kind: 'weapon', id: 'scarh', weight: 7 }, // v93
    { kind: 'weapon', id: 'saiga12', weight: 5 }, // v30 «ВЕТЕР»: полуавто-дробовик
    { kind: 'weapon', id: 'crossbow', weight: 3 }, // v31 «ЗАСОВ»: арбалет — редкость военного тира
    { kind: 'ammo', id: '556', weight: 22 },
    { kind: 'ammo', id: '545', weight: 12 }, // v25 «ЗЕНИТ»
    { kind: 'ammo', id: '762', weight: 22 },
    { kind: 'ammo', id: '45acp', weight: 6 },
    { kind: 'ammo', id: '300mag', weight: 6 },
    { kind: 'ammo', id: '939', weight: 10 },
    { kind: 'ammo', id: '12g', weight: 10 }, // v30 «ВЕТЕР»: картечь в военном тиру
    { kind: 'ammo', id: 'bolt', weight: 6 }, // v31 «ЗАСОВ»: болты (подбираются из стен)
    { kind: 'heal', id: 'firstaid', weight: 14 },
    { kind: 'heal', id: 'firstaid_molle', weight: 6 },   // v249.2 (65.1) дополнение
    { kind: 'heal', id: 'medkit', weight: 6 },
    { kind: 'heal', id: 'painkiller', weight: 10 },
    { kind: 'heal', id: 'energy', weight: 10 },
    { kind: 'vest', id: 'vest2', weight: 10 },
    { kind: 'vest', id: 'vest3', weight: 7 },
    { kind: 'helmet', id: 'helm2', weight: 10 },
    { kind: 'helmet', id: 'helm3', weight: 7 },
    { kind: 'grenade', id: 'grenade', weight: 10 },
    { kind: 'smoke', id: 'smoke', weight: 8 },
    { kind: 'molotov', id: 'molotov', weight: 5 },
    { kind: 'flash', id: 'flash', weight: 8 },
    { kind: 'mine', id: 'mine', weight: 6 }, // v37 «ЗАПАДНЯ»: ловушка — только военный тир
    { kind: 'pnv', id: 'pnv', weight: 2 },  // v38 «СОВА»: ночная оптика — редкость военного тира
    { kind: 'attach', id: 'scope4x', weight: 10 },
    { kind: 'attach', id: 'extmag', weight: 10 },
    { kind: 'attach', id: 'suppressor', weight: 8 },
    { kind: 'attach', id: 'compensator', weight: 6 },
    { kind: 'attach', id: 'reddot', weight: 6 },
    // v230 «28 ПРЕДМЕТОВ»: военная часть выбора юзера — новые
    // гранаты (Ф-1/РГД-5/светошумовая как предметы) + редкости
    { kind: 'prop', id: 'f1', weight: 7 },
    { kind: 'prop', id: 'rgd5', weight: 6 },
    { kind: 'prop', id: 'stun', weight: 5 },
    { kind: 'prop', id: 'ammoWood', weight: 5 },
    { kind: 'prop', id: 'ammoStack', weight: 3 },
  ],
}

export const AMMO_PACKS: Record<AmmoType, [number, number]> = {
  '9mm': [12, 30], '45acp': [10, 25], '556': [10, 30], '545': [10, 30], '762': [10, 30], '12g': [4, 12], '300mag': [5, 10], '939': [10, 20], 'rocket': [1, 2],
  'bolt': [3, 8], // v31 «ЗАСОВ»
  'flare': [1, 2], // v61 «ЗАРНИЦА»: пачка — 1-2 сигнальных патрона
}

// Цвета предметов для миникарты лута
export const WEAPON_COLORS: Record<string, number> = {
  p92: 0x8a8a8a, uzi: 0x9a8a6a, ump: 0x7a8a9a, s686: 0x6a5a4a,
  mk23: 0x4a4f45, // v88
  m16a2: 0x3a3f38, aug: 0x4c5244, // v89
  g17: 0x39404a, p250: 0x2e2e30, colt: 0x744f2e, // v93 «АРСЕНАЛ 15»
  l1a1: 0x5a4f36, scarh: 0x5c5f42, romero: 0x6b4a33, // v93
  s1897: 0x7a5a3a, voron: 0x5a5f6a, nagant: 0x6a6a72, bizon: 0x4a5560,
  p90: 0x50586a,
  m416: 0x5a6a5a, akm: 0x7a4a3a, sks: 0x6a5a3a, kar98: 0x4a4a5a,
  awm: 0x9aa88c, rpk: 0x6a5a5a, vss: 0x4a5a5a,
  svd: 0x6a6448, // v22 «ПОЛДЕНЬ»
  val: 0x3c4a44, // v24 «ГЛУБИНА»
  aks74u: 0x5a4a3a, // v25 «ЗЕНИТ»
  binoc: 0x3a4a5a, // v25 «ЗЕНИТ»
  crossbow: 0x5a4a3a, // v31 «ЗАСОВ»
  aks74: 0x6a5240, ak74m: 0x4a4f42, sv99: 0x3e4a56, tt43: 0x3a3d3f, // v283
  flare: 0xb03418, // v61 «ЗАРНИЦА»: фирменная алая рукоять — видна в луте
}

export const RARITY_COLORS: Record<LootTier, string> = {
  common: '#c8c8c8', mid: '#4da6ff', military: '#c9a227',
}

// ------------------------------------------------------------
// v36 «КАРАУЛ»: СТАНЦИОНАРНЫЙ ПУЛЕМЁТ НСВ-12,7 «УТЁС»
// (4 вышки ИТК-9 + 2 гнезда базы «ЩИТ»). Не носится с собой:
// садишься за него по F. 12.7×108 мм рвёт укрытия и технику,
// но лента кончается, ствол раскаляется, а очередь слышна
// за 900 м — позиция становится центром внимания всего юга.
// ------------------------------------------------------------
export const TURRET = {
  /** урон в тело (×2.0 голова): 2 пули — труп без жилета ур.3 */
  damage: 95, headMul: 2.0,
  /** 0.115 с ≈ 520 выстр/мин — давит очередь, но не лазер */
  rof: 0.115,
  /** лента: 50 патронов, смена 6 с (короб вниз-вверх) */
  belt: 50, beltReload: 6.0,
  /** нагрев: +1/38 за выстрел (38 подряд = раскалён) */
  heatPerShot: 1 / 38,
  /** остывание на ходу 0.16/с (холодный цикл ~6.3 с) */
  coolIdle: 0.16,
  /** в вентиляции после перегрева — быстрее (0.30/с) */
  coolLocked: 0.30,
  /** перегрев при 1.0 → блок до 0.45 (стравливание ~1.8 с) */
  lockAt: 1.0, unlockAt: 0.45,
  /** разброс: холодный ствол почти точен, раскалённый «ведёт» */
  spreadBase: 0.009, spreadHeat: 0.016,
  /** подброс камеры за выстрел — компенсируется мышью */
  recoilPitch: 0.0075,
  /** тряска камеры очередью (эффект мощности) */
  shakeAmp: 0.05,
  /** эффективная дальность (фаллоф от 800 м) */
  range: 800,
  /** ОЧЕРЕДЬ СЛЫШНА ЗА 900 М — всё живое идёт проверять */
  hearRadius: 900,
  /** радиус, откуда можно сесть за пулемёт */
  mountR: 1.75,
  /** вспышка 12.7 мм демаскирует: ×1.6 к заметности на 3 с */
  visMul: 1.6, visT: 3.0,
}

/** v36: «УТЁС» как WeaponDef — для fireHitscan (килл-фид/урон).
 *  НЕ входит в WEAPONS: не попадает в лут/слоты/рукам ботов */
export const TURRET_WPN: WeaponDef = {
  id: 'turret_utyes', name: 'НСВ-12,7 «УТЁС»', cls: 'lmg', ammo: null,
  damage: TURRET.damage, headMul: TURRET.headMul, rof: TURRET.rof,
  magSize: TURRET.belt, reloadTime: TURRET.beltReload,
  bulletSpeed: 890, adsZoom: 1.15, spread: TURRET.spreadBase,
  recoil: TURRET.recoilPitch, range: TURRET.range, tier: 'military',
}

// ------------------------------------------------------------
// v37 «ЗАПАДНЯ»: ОСКОЛОЧНАЯ МИНА «ЛЕПЕСТОК» — первое СТАЦИОНАРНОЕ
// СРЕДСТВО игрока. Не бросок, а ПОСТАНОВКА (B): диск с «усами»-
// датчиками ставится под ноги впереди. Взвод 1.2 с (пищит —
// можно успеть отойти), дальше ЛЮБОЙ, кто пройдёт в 1.15 м —
// бот, машина, сам поставивший — подрыв 118 урона. Мины можно
// расстреливать (детонируют), на миникарте свои мины — красные
// треугольники. Лут: военный тир + ящики смерти + аирдроп.
// Лимит 4 активных: минное поле не развернуть на весь остров.
// Взрыв слышен за 520 м (как колокол) — выжившие идут смотреть.
// ------------------------------------------------------------
export const MINE = {
  /** урон в эпицентре (фаллоф до 0 на радиусе): убивает бота 100 ХП
   *  даже с бронёй ур.2 (граната 105, РПГ 135 — мина между ними) */
  damage: 118,
  /** радиус урона взрыва */
  radius: 7,
  /** взвод: 1.2 с пищалки — честный шанс отойти ставившему */
  armTime: 1.2,
  /** срабатывание от пешего (бот/игрок) */
  triggerR: 1.15,
  /** срабатывание от колеса машины (чуть шире — контрит технику) */
  triggerVehR: 1.5,
  /** урон технике (как у пули ×1.6: джип 160 ХП за 2 подрыва) */
  vehDamage: 190,
  /** лимит активных мин одного игрока */
  maxActive: 4,
  /** кулдаун постановки (наклон поставить) */
  placeCd: 0.8,
  /** подрыв слышен за 520 м — как колокол: окрестность настораживается */
  hearRadius: 520,
  /** дальность постановки от игрока */
  placeDist: 1.4,
  /** мина НЕ ставится в воду (тонет) */
  minDepth: 0.15,
}

// ------------------------------------------------------------
// v38 «СОВА»: ПНВ — прибор ночного видения. ПАССИВНАЯ оптика:
// усиливает уже приходящий свет (экспозиция рендера), НЕ демаскирует
// (в отличие от фонарика ×1.55). Плата — батарея и уязвимость к
// вспышкам («ЗАРЯ» бьёт сильнее, молния слепит на миг).
// ------------------------------------------------------------
export const NV = {
  /** заряд батареи, с — одной ночи хватает с запасом, двух нет */
  batterySec: 90,
  /** усиление экспозиции в полной темноте: base × (1 + boost·darkK)
   *  1.55 → ×2.55 в глухую ночь (как «прокачанное зрение», не «солнце»)
   */
  boost: 1.55,
  /** «ЗАРЯ» через ЭОП бьёт сильнее (усилитель честно усиливает вспышку) */
  flashMul: 1.6,
  /** молния при включённом ПНВ: пелена на столько секунд */
  boltFlashT: 1.1,
  /** тьма подземного хода для ПНВ — почти как ночь (там нет луны) */
  tunnelDark: 0.85,
  /** заряд ниже которого пикнет батарея (с) */
  lowBeep: 15,
}

/** v38: «сколько сейчас темноты» для ПНВ — ночь на улице или тьма хода */
export function nvDarkK(nightK: number, tunnelIn: boolean): number {
  return tunnelIn ? Math.max(nightK, NV.tunnelDark) : nightK
}

/** v38: множитель экспозиции рендера при включённом ПНВ */
export function nvExposureMul(darkK: number): number {
  return 1 + NV.boost * darkK
}

// Управление (для экрана «Управление»)
export const CONTROLS_LIST: [string, string][] = [
  ['W A S D', 'Передвижение / вождение'],
  ['SHIFT', 'Спринт (тратит выносливость — полоса под HP)'],
  ['SPACE', 'Прыжок · тормоз в машине'],
  ['C', 'Присесть'],
  ['Z', 'Лечь (меньше разброс, дальше не видно)'],
  ['X', 'На одно колено (точнее стрельба, ниже приседа)'],
  ['A+SPACE', 'Перекат лёжа ВЛЕВО (Space лёжа — вправо/по взгляду)'],
  ['F со спины', 'Удушение — тихо снять врага, подкравшись сзади (< 1.6 м)'],
  ['ЛКМ', 'Огонь'],
  ['ПКМ', 'Прицеливание (ADS)'],
  ['R', 'Перезарядка'],
  ['F', 'Прыжок с самолёта / подбор / двери / машина / катер «СТРИЖ» / пулемёт «УТЁС» / дрезина «МУРАВЕЙ» / рыбалка'],   // v48: + катер
  ['1 2 3 4', 'Оружие (винтовка ×2 / пистолет / ближний бой)'],
  ['ALT (удерж.)', 'Свободный обзор — осмотреться без поворота стрельбы'],
  ['TAB', 'Инвентарь'],
  ['M', 'Карта'],
  ['G', 'Осколочная граната'],
  ['H', 'Дымовая граната (дым-завеса)'],
  ['J', 'Коктейль Молотова (огненная зона)'],
  ['K', 'Светошумовая «ЗАРЯ» (ослепляет врагов)'],
  ['B', 'Мина «ЛЕПЕСТОК» — поставить у ног (взвод 1.2 с, 4 шт.)'],
  ['L', 'Фонарик (ночью видит дальше — но демаскирует!)'],
  ['N', 'ПНВ «СОВА» — ночное зрение без демаскировки (батарея 90 с, вспышки бьют сильнее)'], // v38
  ['7 8 9 0', 'Бинт / Аптечка / Энергетик / Обезболивающее'],
  ['6', 'Рыба жареная (улов с рыбалки)'],   // v46
  ['T', 'Дичь жареная (охота: олень/кабан/заяц)'],   // v49: раньше без хоткея
  ['Y', 'Грибы жареные (тихая охота: лес/поляна)'],   // v50
  ['5', 'Медпакет (полное лечение)'],
  ['ESC', 'Пауза / настройки'],
]
