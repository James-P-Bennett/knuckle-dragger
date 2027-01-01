// The look of a mountain course. buildWorld picks it when the course data asks for it.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import { buildMassif } from './massif';
import { buildCrags, buildGrinds, buildGroves, buildIce, buildRamps, buildSignage } from './mountain-props';
import { LOW_SUN, bakeShade, buildBridges, buildMountainSnow, snowPaint } from './mountain-snow';
import { buildSets } from './mountain-sets';
import { buildSky } from './sky';
import type { World } from './world';

const HAZE = new THREE.Color(0xc4dbf6);
const NEAR_TREES = 230;
const SIGHT = 760;

export function buildMountain(scene: THREE.Scene, terrain: Terrain): World {
  const group = new THREE.Group();
  const massif = buildMassif();
  const sky = buildSky(massif.mesh);
  const shade = bakeShade(terrain);
  const snow = snowPaint(shade);
  const groves = buildGroves(terrain);
  const sun = new THREE.DirectionalLight(0xffecc8, 2.1);
  sun.position.copy(LOW_SUN);
  const pieces = new THREE.Group();
  group.add(new THREE.HemisphereLight(0xdfeaff, 0x8a9fd6, 1.15), sun, sky.group, pieces);
  const top = terrain.height(terrain.centerX(0), 0);

  // Every piece, with the stretch of course it covers, so only what is near gets drawn.
  const detail: { object: THREE.Object3D; from: number; to: number }[] = [];
  const add = (object: THREE.Object3D): void => {
    pieces.add(object);
    object.updateMatrixWorld(true);
    object.traverse((o) => (o.matrixAutoUpdate = false));
    const b = new THREE.Box3().setFromObject(object);
    detail.push({ object, from: b.min.z, to: b.max.z });
  };
  for (const g of [
    buildMountainSnow(terrain, snow),
    buildBridges(terrain, snow),
    buildRamps(terrain, snowPaint(shade, { offset: true })),
    buildGrinds(terrain),
    buildIce(terrain, snow),
    buildSignage(terrain),
  ]) for (const o of [...g.children]) add(o);
  const sets = buildSets(terrain, snow);
  for (const o of sets.pieces) add(o);
  const hops = sets.jumping.map((j) => {
    add(j.group);
    return { ...j, at: detail[detail.length - 1] };
  });
  groves.group.traverse((o) => (o.matrixAutoUpdate = false));
  pieces.add(groves.group);
  scene.add(group);

  let gone = false;
  const ready = buildCrags(terrain, (g) => {
    if (!gone) add(g);
  }).catch((e: unknown) => console.warn('scenery did not load', e));

  const before = { fog: scene.fog, background: scene.background };
  const fog = new THREE.Fog(HAZE.clone(), 260, 1250);
  scene.fog = fog;
  scene.background = HAZE.clone();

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
      const f = terrain.fogAt(z);
      thick = f.amount;
      fog.near = 260 * Math.pow(f.near / 260, f.amount);
      fog.far = 1250 * Math.pow(f.far / 1250, f.amount);
      // Under a roof the sun is gone.
      const roof = (terrain.course.caves ?? []).reduce((m, c) => Math.max(m, Math.min(1, (z - c.from) / 15, (c.to - z) / 15)), 0);
      sun.intensity = 2.1 - 1.5 * roof;
      sky.update(camera, Math.min(1, f.amount * 0.94), time);
      massif.follow(camera, top);
      for (const l of groves.lods) {
        const near = Math.abs(l.z - z) < NEAR_TREES;
        l.near.visible = near;
        l.far.visible = !near;
      }
      for (const d of detail) d.object.visible = d.to > z - 260 && d.from < z + SIGHT;
      for (const h of hops) {
        if (!h.at.object.visible || h.at.from > z + 260) continue;
        h.group.position.y = Math.max(0, Math.sin(time * 7 + h.phase)) * 0.22;
        h.group.updateMatrix();
        h.group.updateMatrixWorld(true);
      }
    },
    dispose() {
      gone = true;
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
