
import { loadRealGuns, hasLiveFpsKit, animGunActions, realGunIds } from '../src/lib/game/weapons3d'
import * as THREE from 'three'
globalThis.__T = THREE
globalThis.__api = { loadRealGuns, hasLiveFpsKit, animGunActions, realGunIds }
