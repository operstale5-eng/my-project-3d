import { PlayerController } from '../src/lib/game/player'
import { audio } from '../src/lib/game/audio'
import { buildColliderGrid } from '../src/lib/game/physics'
buildColliderGrid([{ kind: 'box', cx: 0, cz: 0, y0: -0.2, y1: 0.02, hx: 40, hz: 40 }])
const p = new PlayerController(audio)
p.setState('parachute')
p.chutePhase = 'flying'
p.chVy = -5
p.chVel.set(0, 0)
p.pos.set(0, 14, 0)
p.flare()
for (let i = 0; i < 120 && p.state === 'parachute'; i++) {
  p.update(0.05, false)
  if (i % 6 === 0) console.log(i, 'y=', p.pos.y.toFixed(2), 'chVy=', p.chVy.toFixed(2), 'flareT=', p.flareT.toFixed(2))
}
console.log('END state=', p.state, 'landing=', JSON.stringify(p.lastLanding), 'hp=', p.hp)
