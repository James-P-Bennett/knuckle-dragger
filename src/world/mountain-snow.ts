// The snow, cliffs and crevasses of a mountain course, with long shadows worked out once when the
// course is built and looked up from a picture afterwards.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import type { Cave } from '../course/format';
import { COLUMNS } from './snow';

/** Low in the sky and off to one side, so cliffs throw shade right across the run. */
export const LOW_SUN = new THREE.Vector3(-0.72, 0.78, -0.34).normalize();

/** The light where the camera is now. Every paint that follows the time of day looks here. */
export const MOOD = {
  warm: { value: new THREE.Color(1, 1, 1) }, // on lit snow
  cool: { value: new THREE.Color(1, 1, 1) }, // in the shade
  sky: { value: new THREE.Color(1, 1, 1) },
  glow: { value: new THREE.Color(1, 1, 1) }, // what the sky turns to near the horizon
  glowing: { value: 0 },
};

const STRIP = 120;
const ROW = 2;
const FINE = 5; // a cell with a wall in it is cut this many times each way
const REACH = 1; // the shade picture is this strong one way or the other, in meters

export interface Shade {
  texture: THREE.DataTexture;
  /** x0, z0, 1 / width, 1 / length: turns a spot on the course into a spot on the picture. */
  area: THREE.Vector4;
}

/** Where the roof of a cave has fallen in. */
export function skylights(c: Cave): number[] {
  const n = Math.max(1, Math.round((c.to - c.from) / 85));
  return Array.from({ length: n }, (_, i) => c.from + ((c.to - c.from) * (i + 0.6)) / n);
}

/** Follow the sun from every square meter and see whether rock or trees stand in the way. */
export function bakeShade(t: Terrain): Shade {
  let lo = Infinity;
  let hi = -Infinity;
  const z0 = -200;
  const z1 = t.course.length + t.course.runout + 380;
  for (let z = z0; z < z1; z += 20) {
    lo = Math.min(lo, t.centerX(z));
    hi = Math.max(hi, t.centerX(z));
  }
  const x0 = Math.floor(lo - 100);
  const w = Math.ceil(hi - lo + 200);
  const n = Math.ceil(z1 - z0);
  const G = 2;
  const gw = Math.ceil(w / G) + 1;
  const gn = Math.ceil(n / G) + 1;
  const ground = new Float32Array(gw * gn);
  for (let j = 0; j < gn; j++) for (let i = 0; i < gw; i++) ground[j * gw + i] = t.baseHeight(x0 + i * G, z0 + j * G);
  const at = (i: number, j: number): number => {
    const a = Math.min(gw - 1.001, Math.max(0, i / G));
    const b = Math.min(gn - 1.001, Math.max(0, j / G));
    const p = Math.floor(a);
    const q = Math.floor(b);
    const k = q * gw + p;
    const u = a - p;
    const v = b - q;
    return (ground[k] * (1 - u) + ground[k + 1] * u) * (1 - v) + (ground[k + gw] * (1 - u) + ground[k + gw + 1] * u) * v;
  };
  const flat = Math.hypot(LOW_SUN.x, LOW_SUN.z);
  const sx = LOW_SUN.x / flat;
  const sz = LOW_SUN.z / flat;
  const rise = LOW_SUN.y / flat;

  // The highest snow in each tile, and then in everything a ray from that tile can pass over. Most
  // rays climb clear of that after a step or two and need not be followed to the end.
  const TILE = 16;
  const LONG = 75;
  const tw = Math.ceil(w / TILE) + 1;
  const tn = Math.ceil(n / TILE) + 1;
  const peak = new Float32Array(tw * tn).fill(-Infinity);
  for (let j = 0; j < gn; j++) {
    for (let i = 0; i < gw; i++) {
      // A spot between two corners reads both, so a corner on a seam counts for the tiles around it.
      for (const q of [Math.max(0, j * G - 2), j * G + 2]) {
        for (const p of [Math.max(0, i * G - 2), i * G + 2]) {
          const k = Math.min(tn - 1, Math.floor(q / TILE)) * tw + Math.min(tw - 1, Math.floor(p / TILE));
          peak[k] = Math.max(peak[k], ground[j * gw + i]);
        }
      }
    }
  }
  const above = new Float32Array(tw * tn);
  for (let j = 0; j < tn; j++) {
    for (let i = 0; i < tw; i++) {
      const di = Math.trunc((sx * LONG) / TILE) + Math.sign(sx);
      const dj = Math.trunc((sz * LONG) / TILE) + Math.sign(sz);
      let m = -Infinity;
      for (let q = Math.max(0, Math.min(j, j + dj)); q <= Math.min(tn - 1, Math.max(j, j + dj)); q++) {
        for (let p = Math.max(0, Math.min(i, i + di)); p <= Math.min(tw - 1, Math.max(i, i + di)); p++) m = Math.max(m, peak[q * tw + p]);
      }
      above[j * tw + i] = m;
    }
  }

  const dark = new Float32Array(w * n).fill(-9);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < w; i++) {
      const y = at(i, j);
      const room = above[Math.floor(j / TILE) * tw + Math.floor(i / TILE)] - y;
      let m = -9;
      // The picture only tells REACH either way apart, so stop once the answer is past that.
      for (let s = 2.5; s < LONG && m < REACH && room - rise * s > -REACH; s += 2.5) m = Math.max(m, at(i + sx * s, j + sz * s) - y - rise * s);
      dark[j * w + i] = m;
    }
  }
  // Each tree is a cone, and the sun draws it out along the snow.
  for (const tree of t.trees) {
    const tall = tree.size * 6;
    const wide = tree.size * 1.45;
    const foot = t.baseHeight(tree.x, tree.z);
    const long = tall / rise + 12;
    const ax = tree.x - x0;
    const az = tree.z - z0;
    const bx = ax - sx * long;
    const bz = az - sz * long;
    for (let j = Math.max(0, Math.floor(Math.min(az, bz) - wide)); j < Math.min(n, Math.max(az, bz) + wide); j++) {
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - wide)); i < Math.min(w, Math.max(ax, bx) + wide); i++) {
        const s = (ax - i) * sx + (az - j) * sz;
        if (s < -wide) continue;
        const d = Math.abs((ax - i) * sz - (az - j) * sx);
        const h = (at(i, j) + rise * s - foot) / tall;
        if (h > 1) continue;
        // Notches down both sides, the shape of stacked branches.
        const r = wide * (1 - Math.max(0, h)) * (0.72 + 0.28 * Math.abs(((h * 6) % 1) * 2 - 1));
        const k = j * w + i;
        dark[k] = Math.max(dark[k], Math.min(r - d, 2));
      }
    }
  }
  // Under a roof it is dark, apart from a patch of day below each hole.
  for (const c of t.course.caves ?? []) {
    const holes = skylights(c);
    for (let j = Math.floor(c.from - z0); j < c.to - z0; j++) {
      const z = z0 + j;
      const half = t.halfWidth(z) + 8;
      const mid = t.centerX(z) - x0;
      for (let i = Math.max(0, Math.floor(mid - half)); i < Math.min(w, mid + half); i++) {
        let m = 2;
        for (const q of holes) m = Math.min(m, (Math.hypot((z - q - 5) / 11, (i - mid - 5) / 8) - 1) * 7);
        dark[j * w + i] = m;
      }
    }
  }
  const data = new Uint8Array(w * n);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(Math.max(0, Math.min(1, 0.5 + dark[i] / (2 * REACH))) * 255);
  const texture = new THREE.DataTexture(data, w, n, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(x0 - 0.5, z0 - 0.5, 1 / w, 1 / n) };
}

const NOISE = /* glsl */ `
float mHash(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p += dot(p, p.yx + 19.19); return fract(p.x * p.y * 95.43); }
float mNoise(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1, 0)), f.x), mix(mHash(i + vec2(0, 1)), mHash(i + vec2(1, 1)), f.x), f.y); }`;

/** One paint for everything white on the mountain, and for the bare rock and ice under it. */
export function snowPaint(shade: Shade, o: { offset?: boolean } = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, polygonOffset: !!o.offset, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSun = { value: LOW_SUN };
    s.uniforms.uWarm = MOOD.warm;
    s.uniforms.uCool = MOOD.cool;
    s.uniforms.uShade = { value: shade.texture };
    s.uniforms.uArea = { value: shade.area };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 lane;\nattribute vec2 ground;\nvarying vec2 vLane;\nvarying vec2 vGround;\nvarying vec3 vN;\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vGround = ground; vN = normal; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uSun;\nuniform sampler2D uShade;\nuniform vec4 uArea;\nuniform vec3 uWarm;\nuniform vec3 uCool;\nvarying vec2 vLane;\nvarying vec2 vGround;\nvarying vec3 vN;\nvarying vec3 vW;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 n = normalize(vN);
        vec3 face = normalize(cross(dFdx(vW), dFdy(vW)));
        if (dot(face, cameraPosition - vW) < 0.0) face = -face;
        float away = length(vW - cameraPosition);
        float light = dot(n, uSun) + (mNoise(vW.xz * 0.09) - 0.5) * 0.14;
        float dark = texture2D(uShade, (vW.xz - uArea.xy) * uArea.zw).r + (mNoise(vW.xz * 1.3) - 0.5) * 0.10;
        float dw = fwidth(dark) + 0.01;
        float shaded = smoothstep(0.5 - dw, 0.5 + dw, dark);

        vec3 lit = vec3(1.0, 0.985, 0.95);
        vec3 mid = vec3(0.83, 0.90, 0.99);
        float w = fwidth(light) + 0.01;
        vec3 snow = mix(mid, lit, smoothstep(0.66 - w, 0.66 + w, light));
        snow = mix(vec3(0.62, 0.72, 0.95), snow, smoothstep(0.40 - w, 0.40 + w, light));

        float edge = abs(vLane.x) - vLane.y;
        float e = fwidth(edge) + 0.02;
        float groomed = 1.0 - smoothstep(-e, e, edge + (mNoise(vW.xz * 0.4) - 0.5) * 2.0);
        // Corduroy, and old tracks that wander across it.
        float fine = fwidth(vLane.x / 0.9) + 0.003;
        float cord = smoothstep(0.42 - fine, 0.42 + fine, abs(fract(vLane.x / 0.9) - 0.5)) * (1.0 - smoothstep(0.1, 0.4, fine));
        snow *= mix(vec3(1.0), vec3(0.94, 0.965, 1.0), cord * groomed);
        float track = 0.0;
        for (int i = 0; i < 3; i++) {
          float k = float(i);
          float run = vLane.x - sin(vW.z * (0.045 + k * 0.013) + k * 2.4) * (6.0 + k * 3.0) + k * 9.0 - 9.0;
          float tw = fwidth(run) + 0.01;
          track = max(track, (1.0 - smoothstep(0.16, 0.16 + tw, abs(run))) * (1.0 - smoothstep(0.2, 0.9, tw)));
        }
        snow = mix(snow, vec3(0.66, 0.77, 0.97), track * 0.75 * groomed);
        // Ruffled by the wind where nobody rides.
        float ww = fwidth(vW.z + vW.x * 0.5) / 3.2 + 0.01;
        if (groomed < 1.0 && ww < 0.5) {
          float wave = (vW.z + vW.x * 0.5 + mNoise(vW.xz * 0.12) * 9.0) / 3.2;
          float ruffle = smoothstep(0.86 - ww, 0.86, fract(wave)) * smoothstep(0.35, 0.6, mNoise(vW.xz * 0.16 + 7.0)) * (1.0 - smoothstep(0.15, 0.5, ww));
          snow = mix(snow, vec3(0.64, 0.75, 0.97), ruffle * (1.0 - groomed) * 0.8);
        }

        vec3 shadeTone = snow * vec3(0.64, 0.73, 0.96);
        snow = mix(snow, shadeTone, shaded);
        // Short pen strokes along the edge of every shadow.
        float pen = (vW.x * 0.8 + vW.z * 0.35) / 0.7 + mNoise(vW.xz * 0.8);
        float pw = fwidth(pen);
        float stroke = (1.0 - smoothstep(0.10, 0.10 + pw, abs(fract(pen) - 0.5))) * (1.0 - smoothstep(0.2, 0.5, pw));
        float rim = smoothstep(0.30, 0.46, dark) * (1.0 - step(0.5, dark));
        snow = mix(snow, shadeTone, stroke * rim * 0.9);

        // Glare ice: blue, with long white scratches.
        float icy = smoothstep(0.45, 0.55, vGround.y + (mNoise(vW.xz * 0.5) - 0.5) * 0.5);
        if (icy > 0.0) {
          float scratch = smoothstep(0.72, 0.76, mNoise(vec2(vW.x * 2.6, vW.z * 0.16)));
          snow = mix(snow, mix(vec3(0.50, 0.80, 0.97), vec3(0.92, 0.98, 1.0), scratch) * mix(vec3(1.0), vec3(0.66, 0.82, 0.98), shaded), icy);
        }

        // Bare walls. Inside a crevasse they are ice, getting deeper blue on the way down.
        float steep = 1.0 - smoothstep(0.50, 0.58, face.y);
        float below = vGround.x;
        float along = vW.x * 0.72 + vW.z;
        float aw = fwidth(along);
        float lw = fwidth(vW.y) * 0.55 + aw * 0.2;
        snow = mix(snow, vec3(0.05, 0.13, 0.36), smoothstep(6.0, 20.0, below));
        vec3 c = snow;
        // Most of the screen is snow, so the walls are only worked out where there are any.
        if (steep > 0.0) {
          float layer = vW.y * 0.55 + mNoise(vec2(along * 0.10, vW.y * 0.2)) * 2.4;
          float seam = (1.0 - smoothstep(0.03, 0.03 + lw, abs(fract(layer) - 0.5))) * (1.0 - smoothstep(0.2, 0.6, lw));
          float split = (1.0 - smoothstep(0.03, 0.08 + aw * 0.2, abs(mNoise(vec2(along * 0.35, vW.y * 0.05)) - 0.5)));
          float facing = step(0.15, dot(face, uSun));
          vec3 rock = mix(vec3(0.30, 0.31, 0.38), vec3(0.42, 0.43, 0.50), step(0.5, mNoise(vec2(along * 0.9, vW.y * 0.4)) * 0.7 + facing * 0.25));
          rock = mix(rock, vec3(0.10, 0.09, 0.16), max(seam * 0.25, split * 0.5));
          float chunk = step(0.5, mNoise(vec2(along * 0.45, vW.y * 0.22 + 3.0)));
          vec3 ice = mix(vec3(0.66, 0.90, 1.0), vec3(0.45, 0.76, 0.98), chunk);
          ice = mix(ice, mix(vec3(0.16, 0.45, 0.86), vec3(0.11, 0.35, 0.76), chunk), smoothstep(3.0, 14.0, below));
          ice = mix(ice, vec3(0.03, 0.09, 0.30), smoothstep(12.0, 32.0, below));
          ice = mix(ice, ice * vec3(0.35, 0.45, 0.72), max(seam, split) * 0.8);
          float inside = smoothstep(0.05, 0.5, below);
          vec3 wall = mix(rock, ice, inside);
          c = mix(snow, wall, steep);
        }
        c *= mix(uWarm, uCool, max(shaded, 1.0 - smoothstep(0.64, 0.68, light)));
        diffuseColor.rgb = pow(min(c, vec3(1.0)), vec3(2.2));`,
      );
  };
  m.customProgramCacheKey = () => `mountain${o.offset ? 1 : 0}`;
  return m;
}

/** Collects loose corners into one shape for the snow paint. */
export class Sheet {
  pos: number[] = [];
  nor: number[] = [];
  lane: number[] = [];
  ground: number[] = [];
  idx: number[] = [];
  add(p: ArrayLike<number>, n: THREE.Vector3, xr: number, half: number, below = 0, ice = 0): number {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n.x, n.y, n.z);
    this.lane.push(xr, half);
    this.ground.push(below, ice);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, c, b, d);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('lane', new THREE.Float32BufferAttribute(this.lane, 2));
    g.setAttribute('ground', new THREE.Float32BufferAttribute(this.ground, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** One strip of snow across the whole hill, built when it is first asked for. */
export interface Strip {
  from: number;
  make(): THREE.Mesh;
}

export function buildMountainSnow(t: Terrain, mat: THREE.Material): Strip[] {
  const end = t.course.length + t.course.runout + 380;
  const n = new THREE.Vector3();
  const nc = COLUMNS.length;
  const gorges = (t.course.gaps ?? []).filter((g) => g.rock).map((g) => ({ from: Math.min(...g.path.map((p) => p.z)) - 60, to: Math.max(...g.path.map((p) => p.z)) + 60, floor: g.depth * 0.9 }));
  const corner = (sheet: Sheet, x: number, z: number, y = t.baseHeight(x, z)): number => {
    // One step each way is enough, and there are a great many corners.
    n.set(y - t.baseHeight(x + 1, z), 1, y - t.baseHeight(x, z + 1));
    // Right beside a drop the slope across it means nothing.
    if (n.y / n.length() < 0.55) n.set(0, 1, 0);
    n.normalize();
    const half = z < -14 || z > t.course.length + t.course.runout + 30 ? -10 : t.halfWidth(z);
    const below = t.gapDepth(x, z);
    const gorge = gorges.find((g) => z > g.from && z < g.to);
    // A gorge is rock all the way down, with a frozen river along the bottom.
    if (gorge) return sheet.add([x, y, z], n, x - t.centerX(z), half, 0, below > gorge.floor ? 1 : 0);
    return sheet.add([x, y, z], n, x - t.centerX(z), half, below, t.surfaceAt(x, z) === 'ice' ? 1 : 0);
  };
  const strip = (from: number): THREE.Mesh => {
    const sheet = new Sheet();
    const rows = STRIP / ROW;
    for (let j = 0; j <= rows; j++) {
      const z = from + j * ROW;
      for (const xr of COLUMNS) corner(sheet, t.centerX(z) + xr, z);
    }
    const y = (i: number): number => sheet.pos[i * 3 + 1];
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < nc - 1; k++) {
        const a = j * nc + k;
        const near = Math.abs(COLUMNS[k]) < 76;
        const ys = [y(a), y(a + 1), y(a + nc), y(a + nc + 1)];
        if (!near || Math.max(...ys) - Math.min(...ys) < 3) {
          sheet.quad(a, a + nc, a + 1, a + nc + 1);
          continue;
        }
        // A wall runs through here. Cut it up so the edge is an edge and not a smear.
        const za = from + j * ROW;
        const first = sheet.pos.length / 3;
        for (let q = 0; q <= FINE; q++) {
          const z = za + (q / FINE) * ROW;
          // Straight between the corners, to meet the big squares next door.
          const xa = t.centerX(za) + ((t.centerX(za + ROW) - t.centerX(za)) * q) / FINE;
          for (let p = 0; p <= FINE; p++) corner(sheet, xa + COLUMNS[k] + (p / FINE) * (COLUMNS[k + 1] - COLUMNS[k]), z);
        }
        for (let q = 0; q < FINE; q++) {
          for (let p = 0; p < FINE; p++) {
            const b = first + q * (FINE + 1) + p;
            sheet.quad(b, b + FINE + 1, b + 1, b + FINE + 2);
          }
        }
      }
    }
    return new THREE.Mesh(sheet.build(), mat);
  };
  const strips: Strip[] = [];
  for (let from = -200; from < end; from += STRIP) strips.push({ from, make: () => strip(from) });
  return strips;
}

/** Snow bridges: a thick slab with a ragged belly, lying where the course data puts a deck. */
export function buildBridges(t: Terrain, mat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  for (const d of (t.course.decks ?? []).filter((q) => !q.built)) {
    const sheet = new Sheet();
    const nz = Math.ceil(d.length);
    const nx = Math.ceil(d.halfWidth * 2);
    const side = new THREE.Vector3();
    const ring: number[][] = [];
    for (let j = 0; j <= nz; j++) {
      const z = d.z + (d.length * j) / nz;
      const row: number[] = [];
      const cx = t.centerX(z) + d.x;
      const arch = Math.sin((j / nz) * Math.PI);
      const thick = 5.5 - 3.2 * arch;
      const half = t.halfWidth(z);
      const top = (u: number): number => t.height(cx + u, z) + 0.02;
      for (let i = 0; i <= nx; i++) {
        const u = THREE.MathUtils.lerp(-d.halfWidth + 0.01, d.halfWidth - 0.01, i / nx);
        row.push(sheet.add([cx + u, top(u), z], up, d.x + u, half));
      }
      for (const [s, deep] of [[1, 0.25], [1, 1], [-1, 1], [-1, 0.25]]) {
        const u = s * (d.halfWidth * (deep < 1 ? 1.06 : 0.55) + 0.3 * Math.sin(z * 1.7 + s));
        side.set(s, 0.1, 0);
        row.push(sheet.add([cx + u, top(s * (d.halfWidth - 0.1)) - thick * deep - 0.5 * Math.sin(z * 2.3 + s * 2), z], side, d.x + u, half, 2 + deep * 7));
      }
      row.push(row[0]);
      ring.push(row);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i + 1 < ring[j].length; i++) sheet.quad(ring[j][i], ring[j + 1][i], ring[j][i + 1], ring[j + 1][i + 1]);
    group.add(new THREE.Mesh(sheet.build(), mat));
  }
  return group;
}
