// Loads packed models (see tools/assets/pack.py) and dresses them for the comic book look.

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import wasm from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url';
import js from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url';
import { ComicOptions, comicShade, toon } from '../art/toon';
import { comicInk } from './comic';
import { hullOf } from './kit';

const FILES = import.meta.glob<string>('/assets/models/*.glb', { query: '?url', import: 'default', eager: true });

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath({ js, wasm }));

export interface Scan {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial; // as scanned
}

const loaded = new Map<string, Promise<Scan>>();
/** One scanned model by file name, without the ending. Loaded once, however often it is asked for. */
export function loadScan(name: string): Promise<Scan> {
  let p = loaded.get(name);
  if (!p) {
    const url = FILES[`/assets/models/${name}.glb`];
    if (!url) return Promise.reject(new Error(`no model called ${name}`));
    p = loader.loadAsync(url).then((g) => {
      let found: THREE.Mesh | null = null;
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        if (!found && o instanceof THREE.Mesh) found = o;
      });
      const mesh = found as THREE.Mesh | null;
      if (!mesh) throw new Error(`${name} holds no mesh`);
      return { geometry: mesh.geometry.applyMatrix4(mesh.matrixWorld), material: mesh.material as THREE.MeshStandardMaterial };
    });
    loaded.set(name, p);
  }
  return p;
}

export interface ScanLook extends ComicOptions {
  tint?: number; // pulls a desert rock toward mountain gray
  tintAmount?: number;
  snow?: number; // 0 none, 1 buried: how much snow lies on whatever faces up
  flatten?: number; // 0 keeps the photo, 1 is plain paint
}

/** A scan as a comic artist would paint it: fewer tones, toon light, hatching, snow on the ledges. */
export function comicScan(scan: Scan, o: ScanLook = {}): THREE.Material {
  const m = new THREE.MeshToonMaterial({ map: scan.material.map, normalMap: scan.material.normalMap, gradientMap: toon(0xffffff).gradientMap });
  const look = { value: new THREE.Vector3(o.tintAmount ?? 0.6, o.snow ?? 0.5, o.flatten ?? 0.6) };
  const tint = { value: new THREE.Color(o.tint ?? 0x7d8699) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uLook = look;
    s.uniforms.uTint = tint;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLook;\nuniform vec3 uTint;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float tone = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        // Push the photo into a few steps of light and dark, the way paint is laid down.
        float steps = (floor(sqrt(tone) * 6.0) + 0.5) / 6.0;
        vec3 paint = mix(diffuseColor.rgb, uTint * (0.35 + steps * 1.5), uLook.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, paint, uLook.z);
        vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float lies = dot(normal, upView) + (tone - 0.3) * 0.5;
        float line = 1.0 - uLook.y;
        float cap = smoothstep(line, line + 0.06, lies) * step(0.001, uLook.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 1.0), cap);`,
      );
  };
  m.customProgramCacheKey = () => 'scan';
  return comicShade(m, o);
}

/** A dressed scan with its ink outline. */
export function inkedScan(scan: Scan, look: ScanLook = {}, thick = 0.03): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(scan.geometry, comicScan(scan, look)), new THREE.Mesh(hullOf(scan.geometry), comicInk(thick)));
  return g;
}
