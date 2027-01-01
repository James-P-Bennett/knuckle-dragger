// The look of the game: flat color bands and inked outlines.
// Outlines are a second copy of each shape, pushed out along its normals and drawn inside out.

import * as THREE from 'three';

const ramp = new THREE.DataTexture(new Uint8Array([105, 180, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = THREE.NearestFilter;
ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

const toonCache = new Map<number, THREE.MeshToonMaterial>();
export function toon(color: number): THREE.MeshToonMaterial {
  let m = toonCache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
    toonCache.set(color, m);
  }
  return m;
}

const flatCache = new Map<number, THREE.MeshBasicMaterial>();
export function flat(color: number): THREE.MeshBasicMaterial {
  let m = flatCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color });
    flatCache.set(color, m);
  }
  return m;
}

export const INK_COLOR = 0x15151d;
const inkCache = new Map<number, THREE.MeshBasicMaterial>();
function ink(thick: number): THREE.MeshBasicMaterial {
  let m = inkCache.get(thick);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
    const t = thick.toFixed(4);
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + normalize(normal) * ${t};`,
      );
    };
    m.customProgramCacheKey = () => `ink${t}`;
    inkCache.set(thick, m);
  }
  return m;
}

export interface PartOptions {
  outline?: boolean;
  thick?: number;
  unlit?: boolean;
}

// One shape of a model, with its ink outline attached.
export function part(geo: THREE.BufferGeometry, color: number, o: PartOptions = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, o.unlit ? flat(color) : toon(color));
  if (o.outline !== false) {
    const hull = new THREE.Mesh(geo, ink(o.thick ?? 0.018));
    hull.name = 'ink';
    mesh.add(hull);
  }
  return mesh;
}
