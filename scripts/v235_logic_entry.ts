// v235_logic_entry.ts — вход для esbuild: НАСТОЯЩИЙ src/lib/game/lootglb.ts
// + three; gltfLoaders подменяется заглушкой v235_logic_stub.ts (плагин в тесте).
import * as THREE from 'three'
export { THREE }
export { pending } from './v235_logic_stub'
export { lootGlbModel, onLootGlbsLoaded, refreshLootGlb, LOOT_GLBS } from '../src/lib/game/lootglb'
