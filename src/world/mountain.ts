// The look of a mountain course. buildWorld picks it when the course data asks for it.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import { buildMassif } from './massif';
import { buildCrags, buildGrinds, buildGroves, buildIce, buildRamps, buildSignage } from './mountain-props';
import { LOW_SUN, MOOD, bakeShade, buildBridges, buildMountainSnow, snowPaint } from './mountain-snow';
import { buildSets } from './mountain-sets';
import { buildSky } from './sky';
import type { World } from './world';

const HAZE = new THREE.Color(0xc4dbf6);
const SIGHT = 760;
const BEHIND = 140;
/** An outline goes once it is this thin or thinner on a screen 1,080 dots high, in dots. */
const THIN = 0.35;
const DOTS = 900; // how many dots one meter takes up from one meter away, at most

export function buildMountain(scene: THREE.Scene, terrain: Terrain): Omit<World, 'crates'> {
  let gone = false;
  const group = new THREE.Group();
  const massif = buildMassif();
  const sky = buildSky(massif.mesh, MOOD);
  const shade = bakeShade(terrain);
  const snow = snowPaint(shade);
  const groves = buildGroves(terrain);
  const sun = new THREE.DirectionalLight(0xffecc8, 2.1);
  sun.position.copy(LOW_SUN);
  const sky0 = new THREE.HemisphereLight(0xdfeaff, 0x8a9fd6, 1.15);
  const pieces = new THREE.Group();
  // Nothing in here moves by itself, and there are far too many pieces to check on every frame.
  pieces.updateMatrixWorld = () => {};
  group.add(sky0, sun, sky.group, pieces);
  const top = terrain.height(terrain.centerX(0), 0);

  // Every piece, with the stretch of course it covers, so only what is near gets drawn.
  interface Detail {
    object: THREE.Object3D;
    box: THREE.Box3;
    /** Its outlines, and how far off each can still be seen. */
    lines: { mesh: THREE.Object3D; within: number }[];
  }
  const detail: Detail[] = [];
  const sizeOf = new THREE.Matrix4();
  const add = (object: THREE.Object3D, name = 'snow'): void => {
    object.name ||= name; // for the checks that ask what stands in the way
    pieces.add(object);
    object.updateMatrixWorld(true);
    const lines: Detail['lines'] = [];
    object.traverse((o) => {
      o.matrixAutoUpdate = false;
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || !o.material.userData.thick) return;
      let size = o.matrixWorld.getMaxScaleOnAxis();
      if (o instanceof THREE.InstancedMesh) {
        let most = 0;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, sizeOf);
          most = Math.max(most, sizeOf.getMaxScaleOnAxis());
        }
        size *= most;
      }
      // The brush is about twice as wide as its name says.
      lines.push({ mesh: o, within: (o.material.userData.thick * 2 * size * DOTS) / THIN });
    });
    detail.push({ object, box: new THREE.Box3().setFromObject(object), lines });
  };
  const builds: [string, THREE.Group][] = [
    ['bridge', buildBridges(terrain, snow)],
    ['ramp', buildRamps(terrain, snowPaint(shade, { offset: true }))],
    ['grind', buildGrinds(terrain)],
    ['ice', buildIce(terrain, snow)],
    ['sign', buildSignage(terrain)],
  ];
  for (const [name, g] of builds) for (const o of [...g.children]) add(o, name);
  // Only the snow in sight is built before the first picture. The rest follows a strip at a time
  // while everybody waits in the gate, or at once if the camera gets there first.
  const strips = buildMountainSnow(terrain, snow);
  const lay = (to: number): void => {
    while (strips.length && strips[0].from < to) add(strips.shift()!.make());
  };
  lay(SIGHT);
  const layRest = async (): Promise<void> => {
    while (strips.length && !gone) {
      await new Promise((r) => setTimeout(r, 12));
      if (strips.length && !gone) lay(strips[0].from + 1);
    }
  };
  const sets = buildSets(terrain, snow);
  for (const o of sets.pieces) add(o, 'set');
  const hops = sets.jumping.map((j) => {
    add(j.group, 'crowd');
    return { ...j, at: detail[detail.length - 1] };
  });
  for (const o of [...groves.children]) add(o, 'tree');
  scene.add(group);

  const crags = buildCrags(terrain, (g) => {
    if (!gone) add(g, 'rock');
  }).catch((e: unknown) => console.warn('scenery did not load', e));
  const ready = Promise.all([crags, layRest()]).then(() => {});

  const before = { fog: scene.fog, background: scene.background };
  const fog = new THREE.Fog(HAZE.clone(), 260, 1250);
  scene.fog = fog;
  scene.background = HAZE.clone();

  const moods = terrain.course.moods ?? [];
  const plain = { sun: sun.color.clone(), sky: sky0.color.clone() };
  const c = new THREE.Color();
  /** The light turns over the last stretch of one section and the first of the next. */
  const setMood = (z: number): void => {
    for (const key of ['warm', 'cool', 'sky'] as const) {
      const out = MOOD[key].value.setRGB(1, 1, 1);
      moods.forEach((m, i) => out.lerp(c.setRGB(...m[key]), i ? Math.max(0, Math.min(1, (z - m.z + 120) / 240)) : 1));
    }
    let amount = 0;
    MOOD.glow.value.setRGB(1, 0.9, 0.8);
    moods.forEach((m, i) => {
      const k = i ? Math.max(0, Math.min(1, (z - m.z + 120) / 240)) : 1;
      amount += ((m.glow?.[3] ?? 0) - amount) * k;
      if (m.glow) MOOD.glow.value.lerp(c.setRGB(m.glow[0], m.glow[1], m.glow[2]), k);
    });
    MOOD.glowing.value = amount;
    sun.color.copy(plain.sun).multiply(MOOD.warm.value);
    sky0.color.copy(plain.sky).multiply(MOOD.cool.value);
  };

  let time = 0;
  let thick = 0;
  return {
    group,
    ready,
    fog: () => thick,
    comic: () => () => {}, // it is always drawn this way
    update(camera, dt) {
      time += dt;
      const z = camera.position.z;
      lay(z + SIGHT);
      const f = terrain.fogAt(z);
      thick = f.amount;
      fog.near = 260 * Math.pow(f.near / 260, f.amount);
      fog.far = 1250 * Math.pow(f.far / 1250, f.amount);
      // Under a roof the sun is gone.
      const roof = (terrain.course.caves ?? []).reduce((m, c) => Math.max(m, Math.min(1, (z - c.from) / 15, (c.to - z) / 15)), 0);
      sun.intensity = 2.1 - 1.5 * roof;
      sky.update(camera, Math.min(1, f.amount * 0.94), time);
      massif.follow(camera, top, f.amount * 0.82);
      setMood(z);
      fog.color.copy(HAZE).multiply(MOOD.sky.value);
      for (const d of detail) {
        const { min, max } = d.box;
        d.object.visible = max.z > z - BEHIND && min.z < z + SIGHT;
        if (!d.object.visible) continue;
        const away = d.box.distanceToPoint(camera.position);
        for (const l of d.lines) l.mesh.visible = away < l.within;
        const { within } = d.object.userData;
        if (within === undefined) continue;
        d.object.children[0].visible = away < within;
        d.object.children[1].visible = away >= within;
      }
      for (const h of hops) {
        if (!h.at.object.visible || h.at.box.min.z > z + 260) continue;
        h.group.position.y = Math.max(0, Math.sin(time * 7 + h.phase)) * 0.22;
        h.group.updateMatrix();
        h.group.updateMatrixWorld(true);
      }
    },
    dispose() {
      gone = true;
      for (const m of [MOOD.warm, MOOD.cool, MOOD.sky]) m.value.setRGB(1, 1, 1);
      MOOD.glowing.value = 0;
      scene.remove(group);
      scene.fog = before.fog;
      scene.background = before.background;
      shade.texture.dispose();
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
