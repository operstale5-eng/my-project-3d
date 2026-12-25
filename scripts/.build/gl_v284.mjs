// src/lib/game/gltfLoaders.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
var GLTFSpecGlossExtension = class {
  constructor(parser) {
    this.parser = parser;
    this.name = "KHR_materials_pbrSpecularGlossiness";
  }
  /** spec-gloss ложится на стандартный PBR-материал (глянец в
   *  glossinessFactor ниже; MeshPhysicalMaterial не нужен) */
  getMaterialType() {
    return THREE.MeshStandardMaterial;
  }
  extendMaterialParams(materialIndex, params) {
    const parser = this.parser;
    const materialDef = parser.json.materials[materialIndex];
    if (!materialDef.extensions || !materialDef.extensions[this.name]) return Promise.resolve([]);
    const pending = [];
    const extensionDef = materialDef.extensions[this.name];
    if (extensionDef.diffuseFactor) {
      const f = extensionDef.diffuseFactor;
      const color = params.color;
      if (color && Array.isArray(f)) {
        color.r = f[0];
        color.g = f[1];
        color.b = f[2];
        params.opacity = f[3];
      }
    }
    if (extensionDef.diffuseTexture) {
      pending.push(
        parser.assignTexture(params, "map", extensionDef.diffuseTexture, THREE.SRGBColorSpace)
      );
    }
    if (extensionDef.specularGlossinessTexture) {
      pending.push(
        parser.assignTexture(params, "glossinessMap", extensionDef.specularGlossinessTexture)
      );
    }
    if (extensionDef.glossinessFactor !== void 0) {
      params.roughness = 1 - extensionDef.glossinessFactor;
    }
    params.metalness = 0;
    return Promise.all(pending);
  }
};
var dracoLoader = null;
var sharedLoader = null;
var DRACO_PATH = "/models/draco/gltf/";
function getGLTFLoader() {
  if (!sharedLoader) {
    ;
    globalThis.__getGLTFLoader = getGLTFLoader;
    sharedLoader = new GLTFLoader();
    try {
      dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath(DRACO_PATH);
      sharedLoader.setDRACOLoader(dracoLoader);
    } catch {
    }
    try {
      sharedLoader.setMeshoptDecoder(MeshoptDecoder);
    } catch {
    }
    sharedLoader.register((parser) => new GLTFSpecGlossExtension(parser));
  }
  return sharedLoader;
}
export {
  GLTFSpecGlossExtension,
  getGLTFLoader
};
