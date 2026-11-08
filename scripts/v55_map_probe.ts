// v55: карта высот + локации + дороги — для выбора трассы реки/плотины
import { terrainHeight, TOWNS_LAYOUT, ROAD_LINKS } from '../src/lib/game/world'

const W = 640, H = 480 // px
const X0 = -800, X1 = 800, Z0 = -600, Z1 = 600
const cvs = `
<canvas id="c" width="${W}" height="${H}"></canvas>
<div id="t"></div>`
const fs = require('fs')
const path = '/tmp/v55_map.html'
fs.writeFileSync(path, `<html><body style="margin:0;background:#222">${cvs}
<script>
const TOWNS = ${JSON.stringify(TOWNS_LAYOUT.map(t => ({ name: t.name, x: t.x, z: t.z, flat: t.flat, radius: t.radius })))}
const ROADS = ${JSON.stringify(ROAD_LINKS)}
</script>
</body></html>`)

// сэмплы высот в node → base64 PNG через простой PPM→PNG? Используем без сжатия:
// рисуем P6 PPM, конвертим через canvas нет — вместо этого отдадим данные в html
const N = 160, M = 120
const heights: number[] = []
for (let j = 0; j < M; j++) {
  for (let i = 0; i < N; i++) {
    const x = X0 + (X1 - X0) * i / (N - 1)
    const z = Z0 + (Z1 - Z0) * j / (M - 1)
    heights.push(terrainHeight(x, z))
  }
}
const html = `<html><body style="margin:0;background:#222">
<canvas id="c" width="${W}" height="${H}" style="image-rendering:pixelated"></canvas>
<script>
const N=${N},M=${M},H=${JSON.stringify(heights.map(h => Math.round(h * 10)))};
const X0=${X0},X1=${X1},Z0=${Z0},Z1=${Z1};
const TOWNS=${JSON.stringify(TOWNS_LAYOUT.map(t => ({ name: t.name, x: t.x, z: t.z, flat: t.flat, radius: t.radius })))};
const ROADS=${JSON.stringify(ROAD_LINKS)};
const c=document.getElementById('c'),g=c.getContext('2d');
const img=g.createImageData(N,M);
for(let j=0;j<M;j++)for(let i=0;i<N;i++){
  const h=H[j*N+i]/10,o=(j*N+i)*4;
  let r,gg,b;
  if(h<-2){r=20;gg=40;b=90}
  else if(h<0){r=30;gg=70;b=120}
  else if(h<0.4){r=90;gg=85;b=70}
  else if(h<3){r=120;gg=110;b=80}
  else if(h<9){r=70+ (h-3)*4;gg=110+(h-3)*6;b=60}
  else if(h<16){r=60;gg=95+(h-9)*5;b=50}
  else if(h<24){r=90+(h-16)*3;gg=80;b=45}
  else {r=200+(h-24)*3;gg=190+(h-24)*3;b=180}
  img.data[o]=r;img.data[o+1]=gg;img.data[o+2]=b;img.data[o+3]=255;
}
// putImage в offscreen и растянуть
const oc=document.createElement('canvas');oc.width=N;oc.height=M;
oc.getContext('2d').putImageData(img,0,0);
g.imageSmoothingEnabled=true;
g.drawImage(oc,0,0,W,H);
const toPx=(x,z)=>[(x-X0)/(X1-X0)*W,(z-Z0)/(Z1-Z0)*H];
// дороги
g.strokeStyle='rgba(255,255,255,0.55)';g.lineWidth=1.5;
for(const [a,b] of ROADS){
  const A=TOWNS[a],B=TOWNS[b];
  g.beginPath();g.moveTo(...toPx(A.x,A.z));g.lineTo(...toPx(B.x,B.z));g.stroke();
}
// локации
g.font='9px monospace';
for(const t of TOWNS){
  const [px,py]=toPx(t.x,t.z);
  g.strokeStyle='rgba(255,80,80,0.9)';g.lineWidth=1;
  g.beginPath();g.arc(px,py,t.radius/ (X1-X0) * W,0,7);g.stroke();
  g.fillStyle='#fff';g.fillText(t.name,px+t.radius/(X1-X0)*W+2,py+3);
}
</script></body></html>`
fs.writeFileSync(path, html)
console.log('html written:', path, 'heights', heights.length)
