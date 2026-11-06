const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    g.scene.traverse(o => {
      if (o.isLineSegments && o.geometry?.attributes?.position) {
        const pos = o.geometry.attributes.position
        let miny = Infinity
        for (let i = 0; i < pos.count; i++) miny = Math.min(miny, pos.getY(i))
        if (miny < 5) {  // интересуют только линии с точками низко/под землёй
          let mnx=1e9,mny=1e9,mnz=1e9,mxx=-1e9,mxy=-1e9,mxz=-1e9; for (let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i); if(x<mnx)mnx=x; if(y<mny)mny=y; if(z<mnz)mnz=z; if(x>mxx)mxx=x; if(y>mxy)mxy=y; if(z>mxz)mxz=z} const bb={min:{x:mnx,y:mny,z:mnz},max:{x:mxx,y:mxy,z:mxz}}
          out.push({
            id: o.id, uuid: o.uuid.slice(0, 8), verts: pos.count,
            name: o.name || '(no name)',
            matColor: o.material?.color ? '#' + o.material.color.getHexString() : '?',
            parentType: o.parent?.type, parentName: o.parent?.name || '',
            bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(v => Math.round(v)),
          })
        }
      }
    })
    return out
  })
  for (const l of res) console.log(JSON.stringify(l))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
