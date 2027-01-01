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
  comic?: ComicOptions | true; // hatched scenery paint instead of plain bands
}

// One shape of a model, with its ink outline attached.
export function part(geo: THREE.BufferGeometry, color: number, o: PartOptions = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, o.unlit ? flat(color) : o.comic ? comicToon(color, o.comic === true ? {} : o.comic) : toon(color));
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
        // The canvas stores see through paint already darkened, so lift it back before mixing.
        diffuseColor.rgb = diffuseColor.rgb * (1.0 - paint.a) + paint.rgb * pow(max(paint.a, 0.02), -1.2);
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

// ---------- the world in the same ink ----------
// Hatching and uneven paint for anything that stands still. The lines are fixed to the world, so
// two rocks side by side share one set of strokes. Things that move should not use this.

export interface ComicOptions {
  scale?: number; // size of the strokes, 1 suits props near a rider, 3 or more suits cliffs
  hatch?: number; // 0 none, 1 full
  paint?: number; // how uneven the paint is, 0 to 1
  ink?: number; // color of the strokes
}

// Adds the comic look to any lit material: toon, lambert or standard. Call it before first use.
export function comicShade<T extends THREE.Material>(m: T, o: ComicOptions = {}): T {
  const uPen = { value: new THREE.Vector4(1 / (o.scale ?? 1), o.hatch ?? 1, o.paint ?? 1, 0) };
  const uPenInk = { value: new THREE.Color(o.ink ?? 0x241d33) };
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.uniforms.uPen = uPen;
    s.uniforms.uPenInk = uPenInk;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPenAt;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 penAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        penAt = instanceMatrix * penAt;
      #endif
      vPenAt = (modelMatrix * penAt).xyz;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPenAt;\nuniform vec4 uPen;\nuniform vec3 uPenInk;\n${NOISE}\n${PEN}`)
      .replace(
        '#include <opaque_fragment>',
        `vec3 penP = vPenAt * uPen.x;
        float penFine = penNoise(penP * 9.0);
        outgoingLight *= 1.0 + (penNoise(penP * 3.1) * 0.6 + penFine * 0.4 - 0.5) * 0.2 * uPen.z;
        #if NUM_DIR_LIGHTS > 0
          float penLit = dot(normalize(normal), directionalLights[0].direction);
          float penDark = smoothstep(0.35, -0.55, penLit);
          // Ground in another shape's shadow gets hatched as well.
          float penSun = dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 0.001);
          penDark = max(penDark, 0.55 * (1.0 - smoothstep(0.0, 0.08, penSun)));
          float penWob = penNoise(penP * 4.0) * 1.3;
          float penCover = penDark * 0.6 * smoothstep(0.1, 0.5, penDark + penFine * 0.45) * smoothstep(0.28, 0.5, penNoise(penP * 2.0 + 4.0) + penDark * 0.3);
          float penMark = penLines(dot(penP, vec3(0.52, 0.78, 0.34)) * 18.0 + penWob, penCover);
          penMark = max(penMark, penLines(dot(penP, vec3(-0.66, 0.6, 0.42)) * 17.0 + penWob, max(0.0, penDark - 0.72) * smoothstep(0.4, 0.6, penFine)));
          outgoingLight = mix(outgoingLight, mix(outgoingLight * 0.3, uPenInk, 0.55), penMark * uPen.y * 0.85);
        #endif
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `${key()}|comic`;
  return m;
}

const comicCache = new Map<string, THREE.MeshToonMaterial>();
/** The comic book version of toon(), for scenery. */
export function comicToon(color: number, o: ComicOptions = {}): THREE.MeshToonMaterial {
  const key = `${color}:${o.scale ?? 1}:${o.hatch ?? 1}:${o.paint ?? 1}:${o.ink ?? -1}`;
  let m = comicCache.get(key);
  if (!m) {
    m = comicShade(new THREE.MeshToonMaterial({ color, gradientMap: ramp }), o);
    comicCache.set(key, m);
  }
  return m;
}
