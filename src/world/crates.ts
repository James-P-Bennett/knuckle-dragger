// LOST AND FOUND crates: old wooden boxes from the lodge, hanging over the snow and turning slowly.
// They burst into planks when somebody rides through one and come back a little later.

import * as THREE from 'three';
import type { CrateSpot } from '../course/build';
import { toon } from '../art/toon';
import { ink } from './kit';

const SIZE = 1.25;
const SIGHT = 420;
const PLANKS = 7; // to a burst crate
const BURST = 0.7; // seconds the planks fly
const GROW = 0.35; // seconds a new crate takes to come up to size

function face(words: boolean): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 5; i++) {
    g.fillStyle = ['#c98d4d', '#bd8144', '#d29a58', '#c08446', '#cb9050'][i];
    g.fillRect(0, i * 51.2, 256, 51.2);
    g.fillStyle = '#6b4224';
    g.fillRect(0, i * 51.2 - 2, 256, 4);
  }
  // A frame of battens with a nail in each corner.
  g.strokeStyle = '#8a5730';
  g.lineWidth = 34;
  g.strokeRect(17, 17, 222, 222);
  g.strokeStyle = '#4a2c18';
  g.lineWidth = 5;
  g.strokeRect(3, 3, 250, 250);
  g.strokeRect(35, 35, 186, 186);
  g.fillStyle = '#2a2230';
  for (const x of [17, 239]) for (const y of [17, 239]) g.fillRect(x - 5, y - 5, 10, 10);
  if (words) {
    g.save();
    g.translate(128, 128);
    g.rotate(-0.07);
    g.fillStyle = '#ffc928';
    g.fillRect(-112, -58, 224, 116);
    g.strokeStyle = '#15151d';
    g.lineWidth = 6;
    g.strokeRect(-112, -58, 224, 116);
    g.fillStyle = '#15151d';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 44px system-ui, sans-serif';
    g.fillText('LOST', 0, -32, 200);
    g.fillText('FOUND', 0, 33, 200);
    g.font = '900 24px system-ui, sans-serif';
    g.fillText('AND', 0, 1, 200);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Crates {
  group: THREE.Group;
  /** open holds the seconds until each crate is back, 0 when it is there. Null hides them all. */
  update(camera: THREE.Camera, dt: number, open: readonly number[] | null): void;
  dispose(): void;
}

export function buildCrates(spots: readonly CrateSpot[]): Crates {
  const group = new THREE.Group();
  const n = spots.length;
  const maps = [face(true), face(false)];
  const box = new THREE.BoxGeometry(SIZE, SIZE, SIZE);
  const side = new THREE.MeshToonMaterial({ map: maps[0], gradientMap: toon(0xffffff).gradientMap });
  const lid = new THREE.MeshToonMaterial({ map: maps[1], gradientMap: toon(0xffffff).gradientMap });
  const body = new THREE.InstancedMesh(box, [side, side, lid, lid, side, side], n);
  // One smooth hull around it, so the outline has no gaps at the corners.
  const round = new THREE.BoxGeometry(SIZE, SIZE, SIZE);
  const p = round.attributes.position;
  const out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    out.fromBufferAttribute(p, i).normalize();
    round.attributes.normal.setXYZ(i, out.x, out.y, out.z);
  }
  const line = new THREE.InstancedMesh(round, ink(0.07), n);
  const shadow = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.75, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x27407e, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
    n,
  );
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(SIZE * 0.95, 0.09, 0.26), toon(0xc98d4d), n * PLANKS);
  for (const m of [body, line, shadow, planks]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  }
  const was = new Float32Array(n);
  const burst = new Float32Array(n).fill(9); // seconds since each crate was broken
  const at = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3();
  let time = 0;
  return {
    group,
    update(camera, dt, open) {
      time += dt;
      group.visible = open !== null && n > 0;
      if (!open || !n) return;
      let shown = 0;
      let flying = 0;
      for (let i = 0; i < n; i++) {
        const s = spots[i];
        const left = open[i] ?? 0;
        if (left > was[i]) burst[i] = 0;
        else burst[i] += dt;
        was[i] = left;
        const ahead = s.z - camera.position.z;
        if (ahead < -30 || ahead > SIGHT) continue;
        if (left < GROW) {
          const k = 1 - left / GROW;
          const turn = time * 0.9 + i * 0.5;
          const y = s.y + Math.sin(time * 2.2 + i * 0.8) * 0.12;
          at.compose(pos.set(s.x, y, s.z), q.setFromEuler(e.set(0.12, turn, 0.08)), size.setScalar(k));
          body.setMatrixAt(shown, at);
          line.setMatrixAt(shown, at);
          at.compose(pos.set(s.x, s.floor + 0.04, s.z), q.identity(), size.set(k, 1, k));
          shadow.setMatrixAt(shown, at);
          shown++;
        }
        const t = burst[i];
        if (t >= BURST) continue;
        for (let j = 0; j < PLANKS; j++) {
          const a = (j / PLANKS) * Math.PI * 2 + i;
          const fast = 4 + ((j * 37) % 5);
          // Thrown down the hill as well, or the rider is past before they are seen.
          pos.set(s.x + Math.cos(a) * fast * t, s.y + (3 + ((j * 13) % 4)) * t - 12 * t * t, s.z + (14 + Math.sin(a) * fast) * t);
          at.compose(pos, q.setFromEuler(e.set(a + t * 9, a * 2 + t * 7, t * 11)), size.setScalar(1 - t / BURST));
          planks.setMatrixAt(flying++, at);
        }
      }
      body.count = line.count = shadow.count = shown;
      planks.count = flying;
      for (const m of [body, line, shadow, planks]) m.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of [body, line, shadow, planks]) {
        m.geometry.dispose();
        m.dispose();
      }
      for (const t of maps) t.dispose();
      side.dispose();
      lid.dispose();
      (shadow.material as THREE.Material).dispose();
    },
  };
}
