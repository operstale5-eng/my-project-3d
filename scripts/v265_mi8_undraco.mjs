// v265: снять Draco с mi8_heli.glb (для headless-пруфа; файл мелкий).
import fs from 'node:fs'
// Draco wasm wrapper ожидает self (браузерный глобал):
globalThis.self = globalThis
// GLTFLoader текстуры: blob → ImageLoader → createImageBitmap.
// В node их нет — подменяем: createImageBitmap возвращает {width,height}
// (текстура не нужна для ГЕОМЕТРИИ; цвет материала останется)
// Worker-полифилл: three DRACOLoader делает new Worker(blobURL, {type:'module'}).
// node: worker_threads — синтаксис совместим через обёртку.
import { Worker as NodeWorker } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
globalThis.Worker = class extends NodeWorker {
  constructor(spec) {
    // spec — blob: URL: получить текст из Blob невозможно напрямую;
    // но three кладёт worker-скрипт В СТРОКУ: workerSourceURL из Blob.
    // Читаем через Blob API: URL.createObjectURL хранит реестр —
    // подменим createObjectURL чтобы запоминать BLOB-тексты:
    const fs = globalThis.__blobFiles
    const p = globalThis.__blobMap?.get(String(spec))
    if (p) {
      super(p, { eval: false })
    } else {
      // не смогли — пусть будет обычный поток (упадёт громко)
      super(spec, { eval: true })
    }
  }
}
globalThis.createImageBitmap = async (blob) => {
  // минимальный Bitmap-объект для THREE.Texture
  return { width: 4, height: 4, close() {} }
}
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

const SRC = 'public/models/vehicles/mi8_heli.glb'
const DST = '/tmp/mi8und/mi8_nodraco.glb'
fs.mkdirSync('/tmp/mi8und', { recursive: true })
const buf = fs.readFileSync(SRC)

// DRACOLoader в node: fetch(file://) не поддерживается — грузим wasm
// сами через подмену THREE.FileLoader на файловый:
const origLoad = THREE.FileLoader.prototype.load
THREE.FileLoader.prototype.load = function (url, onLoad, onProgress, onError) {
  try {
    let p = String(url)
    if (p.startsWith('file://')) p = p.slice(7)
    else if (p.startsWith('/')) p = process.cwd() + p
    if (fs.existsSync(p)) {
      const data = fs.readFileSync(p)
      const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
      this.manager?.itemStart?.(url)
      // GLTFLoader ждёт Response (в новых three): node 24 имеет Response
      Promise.resolve(new Response(ab, { headers: { 'content-type': p.endsWith('.wasm') ? 'application/wasm' : 'model/gltf-binary' } }))
        .then(async resp => { if (onLoad) onLoad(await resp.arrayBuffer()); else { /* loader внутренний путь */ } })
        .then(() => this.manager?.itemEnd?.(url))
        .catch(e => { onError?.(e); this.manager?.itemError?.(url); this.manager?.itemEnd?.(url) })
      return url
    }
  } catch (e) { onError?.(e) }
  return origLoad.call(this, url, onLoad, onProgress, onError)
}

const draco = new DRACOLoader()
draco.setDecoderConfig({ type: 'js' })   // без wasm-Worker — чистый asm.js в главном потоке
draco.setDecoderPath('file://' + process.cwd() + '/public/models/draco/gltf/')
const loader = new GLTFLoader()
loader.setDRACOLoader(draco)
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
loader.parse(ab, '', gltf => {
  let meshes = 0
  gltf.scene.traverse(o => {
    if (o.isMesh) {
      meshes++
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) { if (m) { m.map = null } }
    }
  })
  console.log('Draco декодирован в node: мешей', meshes)
  const exporter = new GLTFExporter()
  exporter.parse(gltf.scene, out => {
    fs.writeFileSync(DST, Buffer.from(out))
    console.log('OK:', DST, Math.round(out.byteLength / 1024), 'КБ (было', Math.round(buf.length / 1024), 'КБ)')
  }, err => console.log('export err:', err.message), { binary: true })
}, err => console.log('parse err:', err.message))
