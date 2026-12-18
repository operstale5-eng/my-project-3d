// v247 ЗАПЕКАЛКА КАРТЫ ЛУНЫ — из ОРИГИНАЛЬНОЙ модели NASA CGI Moon Kit
// (scene.gltf 1,03М трис + атлас 8192×4096) рендерим кубическую панораму
// из центра сферы и разворачиваем её в обычную экваториальную карту
// (4096×2048, север сверху). Дальше игра рисует луну обычной сферой
// (three.SphereGeometry) с этой картой — без Draco и «вязаного шума».
// Развёртка совпадает с SphereGeometry: phi = u·2π, theta = v·π,
// d = (−cosφ·sinθ, cosθ, sinφ·sinθ).
/* global __bake */
import * as THREE from 'three'
import { getGLTFLoader } from '../../src/lib/game/gltfLoaders'

const W = 4096, H = 2048
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 64
document.body.style.margin = '0'
document.body.appendChild(canvas)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.NoToneMapping
renderer.setPixelRatio(1)
renderer.setSize(64, 64, false)

const st = { state: 'init', error: '', url: '', mean: 0, face: 2048, half: true, tris: 0 }

/** half → float */
function halfToFloat(h: number): number {
  const s = (h & 0x8000) ? -1 : 1
  const e = (h >> 10) & 0x1f
  const f = h & 0x3ff
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024)
  if (e === 31) return f ? NaN : s * Infinity
  return s * Math.pow(2, e - 15) * (1 + f / 1024)
}
const toSRGB = (l: number) => l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055

;(window as unknown as { __bake: unknown }).__bake = {
  st,
  async run(): Promise<boolean> {
    try {
      const t0 = performance.now()
      const loader = getGLTFLoader()
      const gltf = await loader.loadAsync('/_dl/moon/scene.gltf')
      let tris = 0
      gltf.scene.traverse(o => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const s = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
        tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3
        // только альбедо-карта: без света, видна изнутри сферы
        m.material = new THREE.MeshBasicMaterial({ map: s.map, side: THREE.BackSide, toneMapped: false, fog: false })
        m.frustumCulled = false
      })
      st.tris = tris
      const scene = new THREE.Scene()
      scene.add(gltf.scene)
      const type = st.half ? THREE.HalfFloatType : THREE.UnsignedByteType
      const cubeRT = new THREE.WebGLCubeRenderTarget(st.face, { type })
      const cam = new THREE.CubeCamera(0.1, 100, cubeRT)
      cam.update(renderer, scene)
      st.state = 'cube ' + Math.round((performance.now() - t0) / 1000) + ' с'
      const rt2 = new THREE.WebGLRenderTarget(W, H, { type })
      const mat = new THREE.ShaderMaterial({
        uniforms: { cube: { value: cubeRT.texture } }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `uniform samplerCube cube; varying vec2 vUv;
          void main(){
            float phi = vUv.x * 6.28318530718;
            float theta = (1.0 - vUv.y) * 3.14159265359;
            vec3 d = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
            gl_FragColor = vec4(texture(cube, d).rgb, 1.0);
          }`,
      })
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
      quad.frustumCulled = false
      renderer.setRenderTarget(rt2)
      renderer.render(quad, new THREE.Camera())
      renderer.setRenderTarget(null)
      // чтение и сборка картинки (sRGB)
      const cv = document.createElement('canvas')
      cv.width = W; cv.height = H
      const ctx = cv.getContext('2d')!
      const img = ctx.createImageData(W, H)
      let sum = 0, bad = 0
      if (st.half) {
        const buf = new Uint16Array(W * H * 4)
        renderer.readRenderTargetPixels(rt2, 0, 0, W, H, buf)
        for (let y = 0; y < H; y++) {
          const src = (H - 1 - y) * W * 4, dst = y * W * 4
          for (let x = 0; x < W; x++) {
            for (let c = 0; c < 3; c++) {
              const l = halfToFloat(buf[src + x * 4 + c])
              if (!Number.isFinite(l)) { bad++; continue }
              const v = Math.max(0, Math.min(255, Math.round(toSRGB(l) * 255)))
              img.data[dst + x * 4 + c] = v
              sum += v
            }
            img.data[dst + x * 4 + 3] = 255
          }
        }
      } else {
        const buf = new Uint8Array(W * H * 4)
        renderer.readRenderTargetPixels(rt2, 0, 0, W, H, buf)
        for (let y = 0; y < H; y++) {
          img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4)
          for (let x = 0; x < W * 4; x += 4) sum += buf[(H - 1 - y) * W * 4 + x]
        }
      }
      ctx.putImageData(img, 0, 0)
      st.mean = +(sum / (W * H * 3)).toFixed(1)
      st.url = cv.toDataURL('image/jpeg', 0.96)
      st.state = 'done ' + Math.round((performance.now() - t0) / 1000) + ' с, bad=' + bad
      return true
    } catch (e) {
      st.error = String(e).slice(0, 400)
      st.state = 'error'
      return false
    }
  },
}
