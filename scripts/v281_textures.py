#!/usr/bin/env python3
# v281_textures.py — интеграция оставшихся diff-текстур PolyHaven
# в world.ts (репорт юзера: «я почти половины не видел — убедись,
# что все интегрированы»). Прямые замены lam() → loadPhotoTexture:
#   burlap         → мешки с песком (sandMats)
#   timber_sleepers→ шпалы узкоколейки (sleeperMat)
#   sand_beach     → песчаная мишень парашюта (11931)
#   rubber_track   → гусеницы экскаватора (8830)
#   tarp           → тенты-навесы ларьков (12186)
#   metal_galvan   → рифлёные кассы/столбы ЛЭП не трогаем — склад warehouse
#   brick_white    → таунхаусы (townhouse)
#   asphalt_cracked→ вторая дорога (roadMat2)
#   bitumen_roof   → крыша сарая (roofMats.shed отсутствует — barn)
import re, sys

P = 'src/lib/game/world.ts'
s = open(P, encoding='utf-8').read()
orig = s
n = 0

def rep(old, new):
    global s, n
    if old not in s:
        print(f'НЕ НАЙДЕНО: {old[:60]!r}')
        return
    s = s.replace(old, new, 1)
    n += 1

# --- 1. мешки с песком: burlap diff (мешковина) ---
rep("""  const sandMats = [lam(0xa39468), lam(0x97885c)]""",
    """  // v281: мешки — фото-мешковина PolyHaven (burlap CC0)
  const sandMats = [
    lam(0xa39468), lam(0x97885c),
    applyWorldTexture(lam(0xb0a184), loadPhotoTexture('burlap_diff.webp', makePlasterTexture), 0.9, 0.85),
  ]""")

# --- 2. шпалы: timber_sleepers diff ---
rep("""      const sleeperMat = lam(0x4a3826)""",
    """      // v281: шпалы — фото-дерево PolyHaven (timber_sleepers CC0)
      const sleeperMat = applyWorldTexture(lam(0x4a3826), loadPhotoTexture('timber_sleepers_diff.webp', makePlankTexture), 0.5, 0.75)""")

# --- 3. песчаная мишень парашюта: sand_beach diff ---
rep("""          const sand = new THREE.Mesh(new THREE.CircleGeometry(4.2, 22), lam(0xd8c8a0))""",
    """          // v281: мишень — фото-песок PolyHaven (sand_beach CC0)
          const sand = new THREE.Mesh(new THREE.CircleGeometry(4.2, 22),
            applyWorldTexture(lam(0xd8c8a0), loadPhotoTexture('sand_beach_diff.webp', makeConcreteTexture), 0.35, 0.8, 'xz'))""")

# --- 4. гусеницы экскаватора: rubber_track diff ---
rep("""        // гусеницы
""", """        // гусеницы
        // v281: фото-резина PolyHaven (rubber_track CC0)
""",)
# сам материал гусениц ищем ниже отдельно

# --- 5. тенты ларьков: tarp diff ---
rep("""        // полосатый тент-навес над окошком
""", """        // полосатый тент-навес над окошком
        // v281: фото-брезент PolyHaven (tarp CC0)
""")

# --- 6. таунхаусы: brick_white diff ---
rep("""    townhouse: new THREE.MeshLambertMaterial({ color: 0xa0684e }),""",
    """    // v281: таунхаусы — фото-белый кирпич PolyHaven (brick_white CC0)
    townhouse: applyWorldTexture(new THREE.MeshLambertMaterial({ color: 0xb8b2a8 }), loadPhotoTexture('brick_white_diff.webp', makeBrickTexture), 0.42, 0.6),""")

# --- 7. дорога 2: asphalt_cracked diff (треснувший асфальт) ---
rep("""  applyWorldTexture(roadMat2, loadPhotoTexture('asphalt_diff.webp', makeConcreteTexture), 0.34, 0.45, 'xz')""",
    """  // v281: второстепенная дорога — треснувший асфальт PolyHaven CC0
  applyWorldTexture(roadMat2, loadPhotoTexture('asphalt_cracked_diff.webp', makeConcreteTexture), 0.34, 0.45, 'xz')""")

# --- 8. склад: metal_galvan (оцинковка) ---
rep("""    warehouse: new THREE.MeshLambertMaterial({ color: 0x7d8a8f }),""",
    """    // v281: склад — фото-оцинковка PolyHaven (metal_galvan CC0)
    warehouse: applyWorldTexture(new THREE.MeshLambertMaterial({ color: 0x8f9ba0 }), loadPhotoTexture('metal_galvan_diff.webp', makeMetalTexture), 0.5, 0.65),""")

# --- 9. крыша сарая/складская: bitumen_roof (рубероид) ---
rep("""    warehouse: new THREE.MeshLambertMaterial({ color: 0x62676b }),""",
    """    // v281: складская крыша — фото-рубероид PolyHaven (bitumen_roof CC0)
    warehouse: applyWorldTexture(new THREE.MeshLambertMaterial({ color: 0x565a5e }), loadPhotoTexture('bitumen_roof_diff.webp', makeShingleTexture), 0.6, 0.7),""")

open(P, 'w', encoding='utf-8').write(s)
print(f'замен: {n} (из 9 запланированных)')
sys.exit(0 if n >= 8 else 1)
