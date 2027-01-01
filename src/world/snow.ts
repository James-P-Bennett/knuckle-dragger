// The snow surface: flat color bands, groomed lines and inked edges, drawn in strips so only the
// stretch in view costs anything.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import { comicUnlit, twin } from './comic';
import { merge, paint } from './kit';

export const SUN = new THREE.Vector3(-0.5, 1, -0.35).normalize();

/** Pen strokes on snow are blue. Black ones make it look dirty. */
export const SNOW_INK = 0x4a6aa8;

const STRIP = 160; // meters of slope in one strip
const ROW = 2;

// Columns are close together on the groomed snow and spread out up the mountainside.
export const COLUMNS: number[] = (() => {
  const half: number[] = [];
  let x = 0;
  while (x < 230) {
    half.push(x);
    x += x < 72 ? 2 : Math.min(20, 2 + (x - 72) * 0.16);
  }
  return [...half.slice(1).reverse().map((v) => -v), ...half];
})();

function snowMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSun = { value: SUN };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 lane;\nvarying vec2 vLane;\nvarying vec3 vN;\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vN = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSun;\nvarying vec2 vLane;\nvarying vec3 vN;\nvarying vec3 vW;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 n = normalize(vN);
        float light = dot(n, uSun);
        vec3 lit = vec3(0.955, 0.975, 1.0);
        vec3 mid = vec3(0.70, 0.83, 0.98);
        vec3 low = vec3(0.46, 0.62, 0.90);
        float w = fwidth(light) + 0.004;
        vec3 snow = mix(mid, lit, smoothstep(0.70 - w, 0.70 + w, light));
        snow = mix(low, snow, smoothstep(0.42 - w, 0.42 + w, light));
        // Groomed snow: lines running down the hill, and wide soft bands across it that make
        // speed easy to read. Both fade out before they get too fine to draw.
        float edge = abs(vLane.x) - vLane.y;
        float e = fwidth(edge) + 0.02;
        float groomed = 1.0 - smoothstep(-e, e, edge);
        float fine = fwidth(vLane.x / 1.1) + 0.003;
        float cord = smoothstep(0.44 - fine, 0.44 + fine, abs(fract(vLane.x / 1.1) - 0.5)) * (1.0 - smoothstep(0.12, 0.45, fine));
        float across = fract(vW.z / 14.0 + abs(vLane.x) * 0.035);
        float wide = fwidth(vW.z / 14.0) + 0.01;
        float band = smoothstep(0.5 - wide, 0.5 + wide, across) * (1.0 - smoothstep(1.0 - wide, 1.0, across));
        band *= 1.0 - smoothstep(0.15, 0.5, wide);
        vec3 worked = snow * mix(vec3(1.0), vec3(0.93, 0.96, 1.0), band);
        worked *= mix(vec3(1.0), vec3(0.90, 0.94, 1.0), cord);
        vec3 wild = snow * vec3(0.90, 0.95, 1.0);
        snow = mix(wild, worked, groomed);
        // A blue line where the groomed snow ends.
        float line = 1.0 - smoothstep(0.28, 0.28 + e, abs(edge));
        snow = mix(snow, vec3(0.34, 0.50, 0.85), line * 0.75);
        // Edited in the same linear space the rest of the scene is lit in.
        diffuseColor.rgb = pow(snow, vec3(2.2));`,
      );
  };
  return m;
}

/** Surface direction for drawing, sampled evenly so shading bands follow the shape. */
function slopeNormal(t: Terrain, x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 1;
  return out
    .set(t.baseHeight(x - e, z) - t.baseHeight(x + e, z), 2 * e, t.baseHeight(x, z - e) - t.baseHeight(x, z + e))
    .normalize();
}

export function buildSnow(t: Terrain): THREE.Group {
  const group = new THREE.Group();
  const mat = snowMaterial();
  twin(mat, () => comicUnlit(mat, { scale: 16, hatch: 0, paint: 0.25 }, 0, PEN_LINES));
  const first = -200;
  const end = t.course.length + t.course.runout + 380;
  const n = new THREE.Vector3();
  const nc = COLUMNS.length;
  for (let from = first; from < end; from += STRIP) {
    const rows = STRIP / ROW;
    const count = (rows + 1) * nc;
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    const lane = new Float32Array(count * 2);
    let i = 0;
    for (let j = 0; j <= rows; j++) {
      const z = from + j * ROW;
      const c = t.centerX(z);
      const w = z < -14 || z > t.course.length + t.course.runout + 120 ? -10 : t.halfWidth(z);
      for (const xr of COLUMNS) {
        const x = c + xr;
        pos.set([x, t.baseHeight(x, z), z], i * 3);
        slopeNormal(t, x, z, n);
        nor.set([n.x, n.y, n.z], i * 3);
        lane.set([xr, w], i * 2);
        i++;
      }
    }
    const idx = new Uint32Array(rows * (nc - 1) * 6);
    let q = 0;
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < nc - 1; k++) {
        const a = j * nc + k;
        idx.set([a, a + nc, a + 1, a + 1, a + nc, a + nc + 1], q);
        q += 6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('lane', new THREE.BufferAttribute(lane, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}

function kickerMaterial(): THREE.MeshBasicMaterial {
  // Drawn a touch nearer than it is, so it wins over the snow below without sitting above the true surface.
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 ramp;\nvarying vec4 vRamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRamp = ramp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRamp;').replace(
      '#include <color_fragment>',
      /* glsl */ `
      // x: meters off the middle, y: meters up the ramp, z: half width, w: length
      float u = abs(vRamp.x);
      float v = vRamp.y;
      vec3 white = vec3(0.95, 0.975, 1.0);
      vec3 blue = vec3(0.55, 0.73, 0.97);
      vec3 shade = vec3(0.40, 0.56, 0.87);
      vec3 orange = vec3(1.0, 0.42, 0.10);
      vec3 inky = vec3(0.082, 0.082, 0.114);
      float s = (v + u * 0.7) / 5.0;
      float e = fwidth(s) + 0.002;
      float f = fract(s);
      float chevron = smoothstep(0.0, e, f) * (1.0 - smoothstep(0.3, 0.3 + e, f));
      float eu = fwidth(u) + 0.01;
      float ev = fwidth(v) + 0.01;
      chevron *= step(1.5, v) * (1.0 - smoothstep(0.75 * vRamp.z, 0.75 * vRamp.z + eu, u));
      vec3 c = mix(white, blue, chevron);
      c = mix(c, orange, smoothstep(vRamp.w - 1.1 - ev, vRamp.w - 1.1 + ev, v));
      c = mix(c, inky, smoothstep(vRamp.w - 0.16 - ev, vRamp.w - 0.16 + ev, v));
      float side = smoothstep(vRamp.z + 0.3 - eu, vRamp.z + 0.3 + eu, u);
      c = mix(c, shade, side);
      float trim = smoothstep(vRamp.z + 0.15, vRamp.z + 0.15 + eu, u) * (1.0 - smoothstep(vRamp.z + 0.4, vRamp.z + 0.4 + eu, u));
      c = mix(c, inky, trim);
      c = mix(c, shade, step(vRamp.w + 0.01, v));
      diffuseColor.rgb = pow(c, vec3(2.2));`,
    );
  };
  return m;
}

/**
 * Kickers are drawn as their own pieces laid over the slope, so the lip stays a hard edge.
 * Each has a painted lip, arrows up the ramp and ink along its edges.
 */
export function buildKickers(t: Terrain): THREE.Group {
  const mat = kickerMaterial();
  twin(mat, () => comicUnlit(mat, { scale: 8, paint: 0.3, ink: SNOW_INK }, 0.5));
  const group = new THREE.Group();
  for (const k of t.kickers) {
    const spread = k.halfWidth + 3;
    const nx = Math.ceil(spread * 2);
    const nz = Math.ceil(k.length);
    const pos: number[] = [];
    const ramp: number[] = [];
    const idx: number[] = [];
    // One extra row hangs down behind the lip.
    for (let j = 0; j <= nz + 2; j++) {
      const up = Math.min(j, nz) / nz;
      const back = j === nz + 2;
      const z = k.z + up * (k.length - 1e-6) + (back ? 1.2 : 0);
      for (let i = 0; i <= nx; i++) {
        const u = -spread + (i / nx) * spread * 2;
        const x = t.centerX(z) + k.x + u;
        pos.push(x, back ? t.baseHeight(x, z) - 0.3 : t.height(x, z) + 0.004, z);
        ramp.push(u, j > nz ? k.length + 1 : up * k.length, k.halfWidth, k.length);
        if (i < nx && j < nz + 2 && j !== nz) {
          const a = j * (nx + 1) + i;
          idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('ramp', new THREE.Float32BufferAttribute(ramp, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}

// The slopes get their own hatching, since flat ground cuts through the shared strokes at a shallow
// angle and turns them into swirls.
// Loose pen strokes running down the groomed snow, which read as speed, and a rough inked edge.
const PEN_LINES = /* glsl */ `
  vec3 pen = vec3(0.06, 0.13, 0.36);
  float side = vLane.x / 1.9;
  float row = floor(side);
  float wobble = (penNoise(vec3(row * 3.7, vW.z * 0.12, 2.0)) - 0.5) * 0.5;
  float stroke = penNoise(vec3(row * 9.1, vW.z * 0.045, 7.0));
  float press = smoothstep(0.56, 0.72, stroke);
  float sw = fwidth(side);
  float nib = 0.014 * press;
  float mark = (1.0 - smoothstep(nib, nib + sw, abs(fract(side) - 0.5 + wobble))) * press * (1.0 - smoothstep(0.12, 0.4, sw));
  float rim = abs(vLane.x) - vLane.y;
  outgoingLight = mix(outgoingLight, pen, mark * 0.7 * step(rim, 0.0));
  float dim = smoothstep(0.50, 0.30, light) * (0.55 + 0.6 * penNoise(vW * 0.11));
  float slant = (vW.z * 0.8 + vW.x * 0.35) / 1.5 + penNoise(vW * 0.16) * 0.9;
  float hatching = penLines(slant, dim * 0.42 * smoothstep(0.3, 0.55, penNoise(vW * 0.07 + 5.0) + dim * 0.25));
  outgoingLight = mix(outgoingLight, pen, hatching * 0.55 * step(0.0, rim));
  float bold = 0.1 + 0.3 * penNoise(vec3(vW.z * 0.35, sign(vLane.x), 3.0));
  outgoingLight = mix(outgoingLight, pen, 0.85 * (1.0 - smoothstep(bold, bold + fwidth(rim), abs(rim))));`;

/** A flat shadow lying on the snow beside something round. */
export function shadowGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  return merge([paint(g, 0xffffff)]);
}
