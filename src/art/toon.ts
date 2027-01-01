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

// ---------- riders ----------
// One program shades a whole rider: painted face, blushing skin, unlit parts and the three bands.

const riderRamp = new THREE.DataTexture(new Uint8Array([120, 205, 255]), 3, 1, THREE.RedFormat);
riderRamp.minFilter = THREE.NearestFilter;
riderRamp.magFilter = THREE.NearestFilter;
riderRamp.needsUpdate = true;

export interface RiderMaterials {
  color: THREE.MeshToonMaterial;
  ink: THREE.MeshBasicMaterial;
  tint: THREE.Color; // what the skin blends toward
  setTint(amount: number): void;
}

export function riderMaterials(face: THREE.Texture): RiderMaterials {
  const uTint = { value: new THREE.Color(0xd92a22) };
  const uTintAmount = { value: 0 };
  const color = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: riderRamp });
  color.onBeforeCompile = (s) => {
    s.uniforms.uTint = uTint;
    s.uniforms.uTintAmount = uTintAmount;
    s.uniforms.uFace = { value: face };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aInfo;\nattribute vec2 aFace;\nvarying vec3 vInfo;\nvarying vec2 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvFace = aFace;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;\nuniform float uTintAmount;\nuniform sampler2D uFace;\nvarying vec3 vInfo;\nvarying vec2 vFace;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint, uTintAmount * vInfo.z);
        vec4 paint = texture2D(uFace, vFace);
        diffuseColor.rgb = diffuseColor.rgb * (1.0 - paint.a) + paint.rgb;
        float plain = max(vInfo.y, paint.a * 0.7);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight = min(outgoingLight * 1.28, vec3(1.0));
        float edge = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
        outgoingLight += diffuseColor.rgb * step(0.72, edge) * 0.14;
        outgoingLight = mix(outgoingLight, diffuseColor.rgb, plain);
        #include <opaque_fragment>`,
      );
  };
  color.customProgramCacheKey = () => 'rider';
  return { color, ink: riderInk, tint: uTint.value, setTint: (a) => (uTintAmount.value = a) };
}

// The ink line keeps a steady width on screen, so riders stay readable far down the hill.
const riderInk = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
riderInk.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aInfo;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_SKINNING
        mat4 inkSkin = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;
        vec3 inkN = (bindMatrixInverse * inkSkin * bindMatrix * vec4(normal, 0.0)).xyz;
      #else
        vec3 inkN = normal;
      #endif
      float inkWide = clamp(-mvPosition.z / projectionMatrix[1][1] * 0.0044, 0.006, 0.05);
      mvPosition.xyz += normalize(normalMatrix * inkN) * inkWide * aInfo.x;
      if (aInfo.x < 0.01) mvPosition.xyz = vec3(0.0, 0.0, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
    );
};
riderInk.customProgramCacheKey = () => 'riderInk';
