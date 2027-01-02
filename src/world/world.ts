// Everything a rider sees around them, built from a course and added to a scene with one call:
//
//   const world = buildWorld(scene, TERRAIN);
//   world.update(camera, dt); // once a frame, before drawing
//
// It sets the scene's fog and background, and adds the sun and sky light.

import * as THREE from 'three';
import type { Terrain } from '../course/build';
import { comicStretch } from './comic';
import { buildCrates } from './crates';
import { buildFences, buildForest, buildGates, buildLifts, buildRails, buildRocks, buildSigns } from './props';
import { buildMountain } from './mountain';
import { FOG_COLOR, SKY_COLOR, buildSky } from './sky';
import { SUN, buildKickers, buildSnow } from './snow';

export interface World {
  group: THREE.Group;
  /** Done when models that load late are in place. The course can be ridden before that. */
  ready: Promise<void>;
  /** How thick the fog is at the camera, 0 to 1. Useful for sound. */
  fog(): number;
  /** A switch for the comic book look on the course between two distances. Off until turned on. */
  comic(from: number, to: number): (on: boolean) => void;
  /** Seconds until each of TERRAIN.crates is back, 0 when it is there. Null, or never called, and none are drawn. */
  crates(open: readonly number[] | null): void;
  update(camera: THREE.Camera, dt: number): void;
  dispose(): void;
}

const LOD_DISTANCE = 260;
/** Small things past this are hidden by haze or too small to see. */
const DETAIL_DISTANCE = 520;

type Land = Omit<World, 'crates'>;

export function buildWorld(scene: THREE.Scene, terrain: Terrain): World {
  const land = terrain.course.look === 'mountain' ? buildMountain(scene, terrain) : buildHill(scene, terrain);
  const crates = buildCrates(terrain.crates);
  crates.group.visible = false;
  let open: readonly number[] | null = null;
  scene.add(crates.group);
  return {
    ...land,
    crates: (now) => void (open = now),
    update(camera, dt) {
      land.update(camera, dt);
      crates.update(camera, dt, open);
    },
    dispose() {
      scene.remove(crates.group);
      crates.dispose();
      land.dispose();
    },
  };
}

function buildHill(scene: THREE.Scene, terrain: Terrain): Land {
  const group = new THREE.Group();
  const sky = buildSky();
  const forest = buildForest(terrain);
  const lifts = buildLifts(terrain);
  const rocks = buildRocks(terrain);
  const fences = buildFences(terrain);
  const rails = buildRails(terrain);
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
  sun.position.copy(SUN);
  group.add(
    new THREE.HemisphereLight(0xeaf4ff, 0x8fa8d0, 1.25),
    sun,
    sky.group,
    buildSnow(terrain),
    buildKickers(terrain),
    forest.group,
    rocks,
    rails,
    fences,
    buildGates(terrain),
    buildSigns(terrain),
    lifts.group,
  );
  // Nothing but the sky and the chairs moves, so skip the per frame matrix work.
  group.traverse((o) => {
    if (o === group || o === sky.group || o.parent === sky.group) return;
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  scene.add(group);

  // Where each small piece sits along the course, so far ones can be switched off.
  const detail = [rocks, rails, fences].flatMap((g) =>
    g.children.map((object) => {
      const b = new THREE.Box3().setFromObject(object);
      return { object, from: b.min.z, to: b.max.z };
    }),
  );

  const fog = new THREE.Fog(SKY_COLOR.clone(), 180, 900);
  const before = { fog: scene.fog, background: scene.background };
  scene.fog = fog;
  scene.background = SKY_COLOR.clone();

  let time = 0;
  let thick = 0;
  return {
    group,
    ready: Promise.resolve(),
    fog: () => thick,
    comic: (from, to) => comicStretch(group, from, to),
    update(camera, dt) {
      time += dt;
      const z = camera.position.z;
      const f = terrain.fogAt(z);
      thick = f.amount;
      // Ease the far distance on a curve, so the fog closes in evenly instead of all at once.
      fog.near = 180 * Math.pow(f.near / 180, f.amount);
      fog.far = 900 * Math.pow(f.far / 900, f.amount);
      fog.color.copy(SKY_COLOR).lerp(FOG_COLOR, f.amount);
      sky.update(camera, Math.min(1, f.amount * 0.94), time);
      lifts.update(time);
      for (const l of forest.lods) {
        const near = Math.abs(l.z - z) < LOD_DISTANCE;
        l.near.visible = near;
        l.far.visible = !near;
      }
      for (const d of detail) d.object.visible = d.to > z - DETAIL_DISTANCE && d.from < z + DETAIL_DISTANCE;
    },
    dispose() {
      scene.remove(group);
      scene.fog = before.fog;
      scene.background = before.background;
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
