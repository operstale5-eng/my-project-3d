
import * as THREE from 'three'
import { getGLTFLoader } from '../src/lib/game/gltfLoaders'

const q = new URLSearchParams(location.search)
const key = q.get('key')!
const [x, y, z] = (q.get('rot') || '0,0,0').split(',').map(Number)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x8fb3d9)
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 8000)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1)
document.body.appendChild(renderer.domElement)
scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x5f7048, 1.4))
const sun = new THREE.DirectionalLight(0xfff1d6, 2.0); sun.position.set(3, 6, 2); scene.add(sun)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x5b7740 }))
ground.rotation.x = -Math.PI / 2; scene.add(ground)

const holder = new THREE.Group(); scene.add(holder)
holder.rotation.set(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180)
const loader = getGLTFLoader()
loader.load('/models/vehicles/' + key + '.glb', g => {
  const root = new THREE.Group(); root.add(g.scene)
  holder.add(root)
  // НОРМАЛИЗАЦИЯ как в game.ts/vehicles3d: масштаб к targetL, низ на 0
  const bb = new THREE.Box3().setFromObject(root)
  const sz = bb.getSize(new THREE.Vector3())
  const target = key === 'c17' ? 53 : (key === 'hm_airplane' ? 8 : 3)
  const s = target / Math.max(sz.x, sz.z)
  root.scale.setScalar(s)
  const bb2 = new THREE.Box3().setFromObject(root)
  const c = bb2.getCenter(new THREE.Vector3())
  root.position.set(-c.x, -bb2.min.y, -c.z)
  ;(window as any).__ready = true
  ;(window as any).__bbox = bb2.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(2))
}, undefined, e => { (window as any).__err = String(e) })

;(window as any).__shot = () => (renderer as any).domElement.toDataURL('image/jpeg', 0.82)
;(window as any).__view = (name: string) => {
  const b = (window as any).__bbox || [10, 5, 10]
  const L = Math.max(b[0], b[1], b[2])
  const d = L * 1.35
  if (name === 'eye') camera.position.set(d * 0.5, L * 0.35, d * 0.8)
  if (name === 'side') camera.position.set(d, L * 0.3, 0)
  if (name === 'top') camera.position.set(0.01, d * 1.4, 0.01)
  if (name === 'front') camera.position.set(0, L * 0.3, d)
  camera.lookAt(0, b[1] * 0.35, 0)
}
function tick() { requestAnimationFrame(tick); renderer.render(scene, camera) }
tick()
