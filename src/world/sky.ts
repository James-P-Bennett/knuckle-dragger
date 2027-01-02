// The far view: a banded sky, flat clouds and a ring of peaks. It follows the camera, so it always
// looks far away and never runs out.

import * as THREE from 'three';

export const SKY_COLOR = new THREE.Color(0xbfe1ff);
export const FOG_COLOR = new THREE.Color(0xdbe7f3);

const RADIUS = 800;

function ridge(seed: number, steps: number, low: number, high: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    // Whole numbers of waves, so the ring closes on itself.
    const v =
      0.5 + 0.28 * Math.sin(a * 5 + seed) + 0.16 * Math.sin(a * 11 + seed * 2.3) + (i % 2 ? 0.16 : -0.12) * (0.6 + 0.4 * Math.sin(a * 7 + seed));
    out.push(low + (high - low) * Math.max(0, v));
  }
  return out;
}

/** One ring of mountains: a lit face and a shaded face on each peak, and snow down to a ragged line. */
function peaks(radius: number, tops: number[], lit: number, shade: number, cap: number, capShade: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const n = tops.length;
  const c = new THREE.Color();
  const at = (i: number, y: number): [number, number, number] => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * radius, y, Math.sin(a) * radius];
  };
  const tri = (a: number[], b: number[], d: number[], color: number): void => {
    pos.push(...a, ...b, ...d);
    c.set(color);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    const ya = tops[i];
    const yb = tops[j % n];
    const face = yb > ya ? shade : lit;
    const snow = yb > ya ? capShade : cap;
    const floor = -260;
    tri(at(i, floor), at(j, floor), at(i, ya), face);
    tri(at(j, floor), at(j, yb), at(i, ya), face);
    // Snow on the upper part, cut off in a zigzag.
    const sa = ya - (yb > ya ? 12 : 46);
    const sb = yb - (yb > ya ? 46 : 12);
    const mid = (sa + sb) / 2 + 14;
    tri(at(i, sa), at(i + 0.5, mid), at(i, ya), snow);
    tri(at(i + 0.5, mid), at(j, sb), at(j, yb), snow);
    tri(at(i + 0.5, mid), at(j, yb), at(i, ya), snow);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** With far given, that is the far view instead of the painted peaks. */
export function buildSky(far?: THREE.Object3D, mood: { sky: { value: THREE.Color }; glow: { value: THREE.Color }; glowing: { value: number } } = { sky: { value: new THREE.Color(1, 1, 1) }, glow: { value: new THREE.Color() }, glowing: { value: 0 } }): { group: THREE.Group; update(camera: THREE.Camera, fog: number, time: number): void } {
  const group = new THREE.Group();
  const haze = { value: 0 };
  const fogColor = { value: FOG_COLOR };
  const veil = (m: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uHaze = haze;
      s.uniforms.uFogColor = fogColor;
      s.vertexShader = atTheBack(s.vertexShader);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHaze;\nuniform vec3 uFogColor;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, uHaze);');
    };
    return m;
  };
  // In front of a real far view the sky comes last, and only where nothing else is.
  const late = far !== undefined;
  const base = { fog: false, depthWrite: false, depthTest: late };
  const atTheBack = (vertex: string): string => (late ? vertex.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w;') : vertex);

  const domeMat = new THREE.MeshBasicMaterial({ ...base, side: THREE.BackSide });
  domeMat.onBeforeCompile = (s) => {
    s.uniforms.uTint = mood.sky;
    s.uniforms.uGlow = mood.glow;
    s.uniforms.uGlowing = mood.glowing;
    s.uniforms.uHaze = haze;
    s.uniforms.uFogColor = fogColor;
    s.vertexShader = atTheBack(s.vertexShader)
      .replace('#include <common>', '#include <common>\nvarying vec3 vDir;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHaze;\nuniform vec3 uFogColor;\nuniform vec3 uTint;\nuniform vec3 uGlow;\nuniform float uGlowing;\nvarying vec3 vDir;')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 d = normalize(vDir);
        // Flat bands with a slow wave in their edges.
        float y = d.y * 6.5 + 0.18 * sin(atan(d.z, d.x) * 5.0);
        float w = fwidth(d.y) * 6.5 + 0.004;
        vec3 sky = vec3(0.749, 0.882, 1.0);
        sky = mix(sky, vec3(0.651, 0.831, 1.0), smoothstep(1.3 - w, 1.3 + w, y));
        sky = mix(sky, vec3(0.525, 0.757, 0.984), smoothstep(2.4 - w, 2.4 + w, y));
        sky = mix(sky, vec3(0.384, 0.651, 0.949), smoothstep(3.6 - w, 3.6 + w, y));
        sky = mix(sky, vec3(0.263, 0.537, 0.886), smoothstep(4.9 - w, 4.9 + w, y));
        // The glow comes up from the horizon in the same flat bands.
        float band = 1.0 - 0.22 * (smoothstep(1.3 - w, 1.3 + w, y) + smoothstep(2.4 - w, 2.4 + w, y) + smoothstep(3.6 - w, 3.6 + w, y) + smoothstep(4.9 - w, 4.9 + w, y));
        #include <opaque_fragment>
        gl_FragColor.rgb = mix(pow(min(mix(sky * uTint, uGlow, uGlowing * band), vec3(1.0)), vec3(2.2)), uFogColor, uHaze);`,
      );
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 24, 24), domeMat);
  dome.renderOrder = late ? 8 : -10;
  group.add(dome);

  // Clouds: rows of overlapping flat discs.
  const discs: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4;
    const y = 190 + ((i * 53) % 150);
    const size = 20 + ((i * 31) % 22);
    for (let k = -2; k <= 2; k++) {
      const b = a + (k * size * 0.85) / 700;
      const r = size * (1 - Math.abs(k) * 0.24);
      const p = new THREE.Vector3(Math.cos(b) * 700, y, Math.sin(b) * 700);
      m.lookAt(new THREE.Vector3(), p, new THREE.Vector3(0, 1, 0));
      discs.push(m.clone().scale(new THREE.Vector3(r * 1.25, r * 0.62, 1)).setPosition(p));
    }
  }
  const clouds = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), veil(new THREE.MeshBasicMaterial({ ...base, color: 0xffffff, side: THREE.DoubleSide })), discs.length);
  discs.forEach((d, i) => clouds.setMatrixAt(i, d));
  clouds.renderOrder = late ? 9 : -9;
  clouds.frustumCulled = false;
  group.add(clouds);

  const range = new THREE.Group();
  const rock = veil(new THREE.MeshBasicMaterial({ ...base, vertexColors: true, side: THREE.DoubleSide }));
  const back = new THREE.Mesh(peaks(680, ridge(1.3, 52, 60, 210), 0x9dbfe8, 0x86abdb, 0xe6f2ff, 0xc4dcf8), rock);
  const front = new THREE.Mesh(peaks(620, ridge(4.1, 38, -10, 130), 0x6f94cc, 0x5a7fbb, 0xf6fbff, 0xaecbf2), rock);
  back.renderOrder = -8;
  front.renderOrder = -7;
  if (!far) range.add(back, front);
  else group.add(far);
  group.add(range);

  return {
    group,
    update(camera, fog, time) {
      group.position.copy(camera.position);
      // The peaks rise as the rider comes down the mountain.
      range.position.y = -75 - Math.max(-60, Math.min(60, camera.position.y * 0.04 + 30));
      clouds.rotation.y = time * 0.003;
      haze.value = fog;
    },
  };
}
