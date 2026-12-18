// v249.2 юнит: «обод» стен ENTERABLE — дверь в стене +x, проём по z ∈ [-doorW, doorW]
const mk=(hx,hz,yaw=0,x=0,z=0)=>{
  const cols=[]; const H=0.15, doorW=1.1
  const cos=Math.abs(Math.cos(yaw)), sin=Math.abs(Math.sin(yaw))
  const rot=(lx,lz)=>[x+lx*Math.cos(yaw)+lz*Math.sin(yaw), z-lx*Math.sin(yaw)+lz*Math.cos(yaw)]
  const wall=(cx0,cz0,lx,lz)=>{
    const [wx,wz]=rot(cx0,cz0)
    const ax=Math.abs(lx), az=Math.abs(lz)
    cols.push({cx:wx,cz:wz,hx:ax*cos/2+az*sin/2+H,hz:ax*sin/2+az*cos/2+H})
  }
  wall(hx-H/2,(doorW+hz)/2,2*H,hz-doorW)
  wall(hx-H/2,-(doorW+hz)/2,2*H,hz-doorW)
  wall(0,hz-H/2,2*hx,2*H)
  wall(0,-(hz-H/2),2*hx,2*H)
  wall(-(hx-H/2),0,2*H,2*hz)
  return cols
}
const inside=(p,c)=>Math.abs(p[0]-c.cx)<=c.hx&&Math.abs(p[1]-c.cz)<=c.hz
let fails=0
const chk=(name,cond)=>{ console.log((cond?'OK  ':'FAIL'), name); if(!cond) fails++ }
const cols=mk(3,2.5)
chk('дверь (3, 0) СВОБОДНА', !cols.some(c=>inside([3,0],c)))
chk('дверь (3, ±0.9) СВОБОДНА (эфф. проём 1.9 м)', !cols.some(c=>inside([3,0.9],c)) && !cols.some(c=>inside([3,-0.9],c)))
chk('стена (3, 1.3) ЗАБЛОКИРОВАНА', cols.some(c=>inside([3,1.3],c)))
chk('стена (3, 2.4) ЗАБЛОКИРОВАНА', cols.some(c=>inside([3,2.4],c)))
chk('стена (0, 2.4) ЗАБЛОКИРОВАНА', cols.some(c=>inside([0,2.4],c)))
chk('стена (-3, 0) ЗАБЛОКИРОВАНА', cols.some(c=>inside([-3,0],c)))
chk('центр (0,0) СВОБОДЕН', !cols.some(c=>inside([0,0],c)))
const c45=mk(3,2.5,Math.PI/4)
chk('yaw45: дверь-направление (2.1,-2.1) СВОБОДНО', !c45.some(c=>inside([2.1,-2.1],c)))
chk('yaw45: стена направления (0,3.2) ЗАБЛОКИРОВАНА', c45.some(c=>inside([0,3.2],c)))
console.log(fails===0?'=== ВСЕ ТЕСТЫ ПРОЙДЕНЫ ===':`=== ${fails} ПРОВАЛОВ ===`)
