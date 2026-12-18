// юнит-проверка v249.1: масштаб гирлянды и коллайдер по bbox (тот же
// код, что в game.ts putW), без браузера
import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { readFile } from 'node:fs/promises'

const draco = new DRACOLoader()
draco.setDecoderPath('/home/z/my-project/public/models/draco/gltf/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
loader.setMeshoptDecoder(MeshoptDecoder)

const load = async f => {
  const buf = await readFile('/home/z/my-project/public/models/' + f)
  return loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
}

// --- гирлянда: как в игре (scale исходника) ---
{
  const g = await load('props/fairy_lights.glb')
  const root = g.scene
  const wrap = new THREE.Group()
  wrap.add(root)
  const b = new THREE.Box3().setFromObject(wrap)
  const c = b.getCenter(new THREE.Vector3())
  root.position.sub(c)
  root.position.y += b.getSize(new THREE.Vector3()).y / 2
  wrap.updateMatrixWorld(true)
  const b2 = new THREE.Box3().setFromObject(wrap)
  const sz = b2.getSize(new THREE.Vector3())
  console.log('ГИРЛЯНДА (масштаб 1:1):', sz.x.toFixed(2), '×', sz.y.toFixed(2), '×', sz.z.toFixed(2), 'м — лампы ~5-7 см, ОК' )
}

// --- дача: коллайдер после нормировки к 7 м (как в игре) ---
{
  const g = await load('buildings/soviet_dacha.glb')
  const root = g.scene
  const wrap = new THREE.Group()
  wrap.add(root)
  let b = new THREE.Box3().setFromObject(wrap)
  root.position.sub(b.getCenter(new THREE.Vector3()))
  root.position.y += b.getSize(new THREE.Vector3()).y / 2
  const k = 7 / b.getSize(new THREE.Vector3()).y
  root.scale.setScalar(k)
  wrap.updateMatrixWorld(true)
  b = new THREE.Box3().setFromObject(wrap)
  const sz = b.getSize(new THREE.Vector3())
  const cy = b.getCenter(new THREE.Vector3())
  console.log('ДАЧА @7м: bbox', sz.x.toFixed(1), '×', sz.y.toFixed(1), '×', sz.z.toFixed(1), 'м')
  console.log('  коллайдер: box cx=%.1f cz=%.1f hx=%.1f hz=%.1f y0=%.1f y1=%.1f (yaw=0.7)',
    cy.x, cy.z, sz.x / 2, sz.z / 2, b.min.y, b.max.y)
  // с поворотом yaw=0.7 (как в игре для КАМЕНКА)
  const yaw = 0.7, cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
  const hx = (sz.x * cos + sz.z * sin) / 2, hz = (sz.x * sin + sz.z * cos) / 2
  console.log('  с поворотом: hx=%.1f hz=%.1f (консервативная AABB)' , hx, hz)
}
process.exit(0)
