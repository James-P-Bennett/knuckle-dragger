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

// Comic book shading: paint that is never quite even, and pen hatching that thickens in the shadows.
// Everything is anchored to the rest shape, so the lines ride along with the body.
const NOISE = `
float penHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float penNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(penHash(i), penHash(i + vec3(1,0,0)), f.x), mix(penHash(i + vec3(0,1,0)), penHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(penHash(i + vec3(0,0,1)), penHash(i + vec3(1,0,1)), f.x), mix(penHash(i + vec3(0,1,1)), penHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const PEN = `
float penLines(float s, float cover) {
  float w = fwidth(s);
  float d = abs(fract(s) - 0.5) * 2.0;
  float line = smoothstep(1.0 - cover - w * 2.0, 1.0 - cover + w, d);
  return mix(line, cover * 0.6, smoothstep(0.25, 0.6, w)) * smoothstep(0.02, 0.12, cover);
}`;

export function riderMaterials(face: THREE.Texture, comic = false): RiderMaterials {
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
    if (comic) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${NOISE}\n${PEN}`)
        .replace(
          '#include <opaque_fragment>',
          `float cloth = 1.0 - vInfo.y;
          float onFace = step(0.004, vFace.x); // the face has its own drawn lines
          float blotch = penNoise(vRest * 11.0) * 0.6 + penNoise(vRest * 34.0) * 0.4;
          outgoingLight *= 1.0 + (blotch - 0.5) * 0.24 * cloth;
          #if NUM_DIR_LIGHTS > 0
            float lit = dot(normalize(normal), directionalLights[0].direction);
            float dark = smoothstep(0.42, -0.55, lit);
            float rough = penNoise(vRest * 26.0);
            float wob = penNoise(vRest * 14.0) * 1.3;
            float cover = dark * 0.62 * smoothstep(0.1, 0.5, dark + rough * 0.45);
            float pen = penLines(dot(vRest, vec3(0.52, 0.78, 0.34)) * 62.0 + wob, cover * (vInfo.z > 0.5 ? 0.3 : 1.0) * (1.0 - onFace) * smoothstep(0.28, 0.5, penNoise(vRest * 7.0 + 4.0) + dark * 0.3));
            pen = max(pen, penLines(dot(vRest, vec3(-0.66, 0.6, 0.42)) * 58.0 + wob, max(0.0, dark - 0.78) * 1.1 * (1.0 - vInfo.z) * smoothstep(0.4, 0.6, rough)));
            outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.2, 0.16, 0.25), pen * cloth * step(0.02, dark));
            // Dry brush highlight on the lit side.
            outgoingLight += diffuseColor.rgb * smoothstep(0.86, 0.95, lit + (rough - 0.5) * 0.22) * 0.16 * cloth;
          #endif
          float turned = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
          outgoingLight = mix(outgoingLight, outgoingLight * 0.25, smoothstep(0.8, 0.9, turned + (penNoise(vRest * 20.0) - 0.5) * 0.22) * cloth * 0.85 * (1.0 - onFace));
          #include <opaque_fragment>`,
        );
    }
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
  color.customProgramCacheKey = () => (comic ? 'riderComic' : 'rider');
  return { color, ink: comic ? comicInk : riderInk, tint: uTint.value, setTint: (a) => (uTintAmount.value = a) };
}

// The ink line keeps a steady width on screen, so riders stay readable far down the hill.
function makeInk(comic: boolean): THREE.MeshBasicMaterial {
const m = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
m.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 aInfo;\n${comic ? NOISE : ''}`)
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
      mvPosition.xyz += normalize(normalMatrix * inkN) * inkWide * aInfo.x${comic ? ' * (0.35 + 1.5 * penNoise(position * 9.0))' : ''};
      if (aInfo.x < 0.01) mvPosition.xyz = vec3(0.0, 0.0, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
    );
};
m.customProgramCacheKey = () => (comic ? 'comicInk' : 'riderInk');
return m;
}
const riderInk = makeInk(false);
const comicInk = makeInk(true); // a pen line that swells and thins
