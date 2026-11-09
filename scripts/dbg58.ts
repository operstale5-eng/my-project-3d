import { PlayerController } from '../src/lib/game/player'
import { GameAudio } from '../src/lib/game/audio'
const audio = new GameAudio()
const p = new PlayerController(audio)
p.pos.set(-700, 6, 500)
p.yaw = 0; p.pitch = 0
p.setState('parachute')
for (let i = 0; i < 60; i++) {
  p.update(0.05, false)
  if (i % 8 === 0 || p.state !== 'parachute') {
    console.log(i, 'y=', p.pos.y.toFixed(2), 'state=', p.state, 'phase=', p.chutePhase, 'chVy=', p.chVy.toFixed(2))
  }
  if (p.state !== 'parachute') break
}
