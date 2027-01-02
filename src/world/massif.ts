// The far view of a mountain course: real peaks standing around a valley with a lake, a forest and
// a town in it. One shape, drawn first and always behind everything else.

import * as THREE from 'three';
import { SKY_COLOR } from './sky';
import { LOW_SUN, MOOD } from './mountain-snow';

const AROUND = 420;
const OUT = 44;
const NEAR = 420;
const FAR = 1340;

const fract = (v: number): number => v - Math.floor(v);
const hash = (x: number, z: number): number => fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
function noise(x: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = x - i;
  const v = z - j;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
/** Sharp crests with gullies between them. */
function ridges(x: number, z: number): number {
  let y = 0;
  let amp = 1;
  let f = 1;
  let held = 1;
  for (let o = 0; o < 5; o++) {
    const r = 1 - Math.abs(2 * noise(x * f + o * 17.3, z * f - o * 9.1) - 1);
    y += r * r * amp * held;
    held = Math.min(1, r * r * 1.6);
    amp *= 0.5;
    f *= 2.07;
  }
  return y / 1.6;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Downhill is open: the valley runs away in front of the rider.
  const ahead = Math.max(0, z / r);
  const wall = smooth(0.35, 0.97, ahead);
  const start = 480 + wall * 430;
  const rise = smooth(start, start + 420, r);
  const big = ridges(x * 0.0021 + 3.1, z * 0.0021 + 8.4);
  const foot = ridges(x * 0.005 + 40, z * 0.005) * 90 * smooth(start - 260, start, r) * (1 - rise * 0.6);
  return -300 + foot + rise * (190 + big * 620);
}

export function buildMassif(): { mesh: THREE.Mesh; follow(camera: THREE.Camera, top: number, haze: number): void } {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const n = new THREE.Vector3();
  for (let j = 0; j <= OUT; j++) {
    const r = NEAR * Math.pow(FAR / NEAR, j / OUT);
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const e = 6;
      n.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
      pos.push(x, heightAt(x, z), z);
      nor.push(n.x, n.y, n.z);
      if (i < AROUND && j < OUT) {
        const k = j * (AROUND + 1) + i;
        idx.push(k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const fog = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uSun: { value: LOW_SUN }, uSky: { value: SKY_COLOR }, uTint: MOOD.sky, uWarm: MOOD.warm, uCool: MOOD.cool, uFog: fog },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999 - 0.03; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform vec3 uSky; uniform vec3 uTint; uniform vec3 uWarm; uniform vec3 uCool; uniform float uFog; varying vec3 vP; varying vec3 vN;
      float h2(vec2 p) { p = fract(p * vec2(0.3183, 0.3679) + 0.1); p += dot(p, p.yx + 19.19); return fract(p.x * p.y * 95.43); }
      float n2(vec2 x) { vec2 i = floor(x); vec2 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 n = normalize(vN);
        float rough = n2(vP.xz * 0.06 + vP.y * 0.05) * 0.6 + n2(vP.xz * 0.17 - vP.y * 0.09) * 0.4;
        float light = dot(n, uSun) + (rough - 0.5) * 0.35;
        float w = fwidth(light) + 0.01;
        float lit = smoothstep(0.42 - w, 0.42 + w, light);
        vec3 snow = mix(vec3(0.64, 0.74, 0.96), vec3(1.0, 0.985, 0.95), lit);
        vec3 rock = mix(vec3(0.33, 0.39, 0.61), vec3(0.55, 0.57, 0.68), lit);
        float fleck = n2(vP.xz * 0.35 + vP.y * 0.22);
        float bare = n.y + (rough - 0.5) * 0.62 + (fleck - 0.5) * 0.16;
        float bw = fwidth(bare) + 0.01;
        vec3 c = mix(rock, snow, smoothstep(0.43 - bw, 0.43 + bw, bare));
        // Pen lines down the rock.
        float gully = n2(vec2(atan(vP.z, vP.x) * 150.0, vP.y * 0.012)) ;
        float gw = fwidth(gully) + 0.01;
        c = mix(c, c * vec3(0.62, 0.64, 0.78), (1.0 - smoothstep(0.03, 0.03 + gw, abs(gully - 0.5))) * 0.4 * smoothstep(0.45, 0.6, n2(vP.xz * 0.02 + vP.y * 0.02)));
        // Below the snow line: dark forest in patches, fields, a lake and a town.
        float low = 1.0 - smoothstep(-215.0, -150.0, vP.y + (rough - 0.5) * 60.0);
        vec3 wood = mix(vec3(0.15, 0.33, 0.37), vec3(0.21, 0.43, 0.43), lit);
        vec3 field = vec3(0.86, 0.92, 0.99);
        vec3 valley = mix(field, wood, smoothstep(0.47, 0.50, n2(vP.xz * 0.013 + 3.0) * 0.7 + n2(vP.xz * 0.06) * 0.3));
        vec2 q = (vP.xz - vec2(-70.0, 690.0)) / vec2(170.0, 95.0);
        float shore = length(q) + (n2(vP.xz * 0.02) - 0.5) * 0.5;
        valley = mix(valley, vec3(0.96, 0.98, 1.0), 1.0 - smoothstep(1.06, 1.08, shore));
        valley = mix(valley, mix(vec3(0.30, 0.58, 0.88), vec3(0.55, 0.78, 0.96), step(0.62, n2(vP.xz * vec2(0.012, 0.09)))), 1.0 - smoothstep(0.98, 1.0, shore));
        vec2 t = vP.xz - vec2(175.0, 660.0);
        vec2 cell = floor(t / 9.0);
        vec2 in9 = abs(fract(t / 9.0) - 0.5);
        float home = step(max(in9.x, in9.y * 1.3), 0.3) * step(length(t / vec2(1.3, 1.0)) + h2(cell) * 50.0, 88.0);
        valley = mix(valley, mix(vec3(0.72, 0.30, 0.27), vec3(0.96, 0.78, 0.42), step(0.5, h2(cell + 4.0))), home);
        c = mix(c, valley, low);
        // Far ridges go pale and blue.
        float r = length(vP.xz);
        float haze = smoothstep(500.0, 1500.0, r) * 0.42 + (1.0 - smoothstep(-330.0, 40.0, vP.y)) * 0.20;
        vec3 sky = pow(uSky, vec3(1.0 / 2.2));
        c = min(mix(c * mix(uCool, uWarm, lit), sky * uTint * mix(vec3(1.0), uWarm, 0.5), haze), vec3(1.0));
        gl_FragColor = vec4(pow(mix(c, vec3(0.87, 0.91, 0.96) * uTint, uFog), vec3(2.2)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  // Drawn after everything solid, so the card only paints what shows between it. The depth above
  // squeezes the whole range into the last sliver, behind anything else however near it really is.
  mesh.renderOrder = 7;
  mesh.frustumCulled = false;
  return {
    mesh,
    // It sits in a group that moves with the camera. Lag a little, so ridges slide past each other.
    follow(camera, top, haze) {
      fog.value = haze;
      const down = 1 - Math.max(0, Math.min(1, camera.position.y / Math.max(1, top)));
      mesh.position.set(-camera.position.x * 0.12, down * 130 - 30, -camera.position.z * 0.06);
    },
  };
}
