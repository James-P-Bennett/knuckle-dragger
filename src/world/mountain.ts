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
const NEAR_TREES = 230;
const SIGHT = 760;
const BEHIND = 140;

export function buildMountain(scene: THREE.Scene, terrain: Terrain): World {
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
  group.add(sky0, sun, sky.group, pieces);
  const top = terrain.height(terrain.centerX(0), 0);

  // Every piece, with the stretch of course it covers, so only what is near gets drawn.
  const detail: { object: THREE.Object3D; from: number; to: number; near: number; far: number }[] = [];
  /** Drawn while its start is between near and far meters ahead of the camera. */
  const add = (object: THREE.Object3D, near = -Infinity, far = SIGHT): void => {
    pieces.add(object);
    object.updateMatrixWorld(true);
    object.traverse((o) => (o.matrixAutoUpdate = false));
    const b = new THREE.Box3().setFromObject(object);
    detail.push({ object, from: b.min.z, to: b.max.z, near: near || -Infinity, far });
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
  const ready = buildCrags(terrain, (g, near, far) => {
    if (!gone) add(g, near, far);
  }).catch((e: unknown) => console.warn('scenery did not load', e));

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
      for (const l of groves.lods) {
        const near = Math.abs(l.z - z) < NEAR_TREES;
        l.near.visible = near;
        l.far.visible = !near;
      }
      for (const d of detail) d.object.visible = d.to > z - BEHIND && d.from < z + d.far && d.from >= z + d.near;
      for (const h of hops) {
        if (!h.at.object.visible || h.at.from > z + 260) continue;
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
