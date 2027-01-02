// A finished rider: one skinned mesh with its ink outline, a skeleton, a painted face and an
// animator. Call update every frame with what the rider is doing. See src/art/README.md.

import * as THREE from 'three';
import { Animator, RideState } from './animator';
import type { Look, Ride } from './cast';
import { Expression, Face, MAX_DAMAGE } from './face';
import { Model, ROUND_HEAD } from './model';
import { OUTFITS, gear } from './outfits';
import type { MoveName, PoseName } from './poses';
import { AVERAGE, Rig, measure } from './rig';
import { setDetail } from './sculpt';
import { riderMaterials } from './toon';

export { MAX_DAMAGE };
export type { Expression, MoveName, PoseName, RideState };

export interface Character {
  root: THREE.Group; // feet at y = 0, travel direction is +z
  body: THREE.Group; // the whole rider, kept for code that wants to squash or tilt it
  head: THREE.Object3D; // follows the head, for cameras and speech bubbles
  setDamage(level: number): void; // 0 clean, 1 black eye, 2 nosebleed, 3 bandage, 4 missing teeth
  setRage(on: boolean): void; // face goes red
  update(dt: number, state?: RideState): void; // call once per frame, after placing root
  hold(pose: PoseName | null, instant?: boolean): void; // stay in a pose, null returns to riding
  play(move: MoveName, speed?: number, instant?: boolean): void; // one move on top of everything else
  stop(): void; // end the current move early
  express(e: Expression | null): void; // fix the face, null lets the action decide
  talk(open: number): void; // mouth opening while a voice line plays, 0 to 1
  lookAt(x: number, y: number): void; // eyes, -1 to 1 each way
  aim(yaw: number | null): void; // turn the upper body toward an opponent, radians from straight ahead
  steady(seed: number): void; // blink and breathe the same way every time, for staged scenes
  anim: Animator;
  rig: Rig;
  triangles: number;
  dispose(): void;
}

const RACE_TRIANGLES = 7400;
const geometries = new Map<string, { geo: THREE.BufferGeometry; model: Model }>();

// Race quality is for the hill. Close quality is for menus, the podium and the cast page.
let usual: 'race' | 'close' = 'race';
/** Riders built inside make get this quality unless they ask for another. For staged scenes. */
export function withQuality<T>(quality: 'race' | 'close', make: () => T): T {
  const before = usual;
  usual = quality;
  try {
    return make();
  } finally {
    usual = before;
  }
}

export function buildCharacter(look: Look, ride: Ride, quality: 'race' | 'close' = usual): Character {
  const outfit = OUTFITS[look.outfit];
  const build = { ...AVERAGE, ...outfit.build };
  const rest = measure(build, ride);

  // The mesh only depends on who it is, so a second copy of a rider costs nothing.
  const key = `${look.outfit}:${ride}:${quality}`;
  let made = geometries.get(key);
  if (!made) {
    // Race models get simpler until they fit the budget. The outline draws each one twice.
    let model!: Model;
    for (const detail of quality === 'race' ? [0.5, 0.42, 0.36, 0.3, 0.25, 0.2] : [1]) {
      setDetail(detail);
      model = new Model(look, build, rest, ride);
      model.headShape = { ...ROUND_HEAD, ...outfit.head };
      outfit.dress(model);
      gear(look.outfit, model);
      if (model.sc.triangleCount < RACE_TRIANGLES) break;
    }
    setDetail(1);
    const geo = model.sc.build();
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6);
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-2.4, -1, -2.4), new THREE.Vector3(2.4, 3, 2.4));
    made = { geo, model };
    geometries.set(key, made);
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  const figure = new THREE.Group();
  figure.scale.setScalar(look.height);
  figure.position.y = (ride === 'board' ? 0.034 : 0.028) * look.height;
  root.add(body);
  body.add(figure);

  const rig = new Rig(rest, build, ride, outfit.stick ?? false);
  rig.lieUp = Math.max(made.model.R * 0.95, build.chestDepth + 0.03) - 0.17;
  for (const t of made.model.tails) rig.addTail(t);
  figure.add(rig.top);

  const face = new Face(outfit.face, quality === 'race' ? 512 : 1024);
  const mats = riderMaterials(face.texture, outfit.face.comic !== undefined);
  mats.tint.set(outfit.tint ?? 0xd92a22);
  const skin = new THREE.SkinnedMesh(made.geo, mats.color);
  const ink = new THREE.SkinnedMesh(made.geo, mats.ink);
  for (const m of [skin, ink]) {
    m.bind(rig.skeleton, new THREE.Matrix4());
    m.boundingSphere = made.geo.boundingSphere;
    m.boundingBox = made.geo.boundingBox;
    figure.add(m);
  }
  skin.castShadow = true;
  ink.name = 'ink';

  const head = new THREE.Object3D();
  head.position.copy(made.model.headAt).sub(rest.at.head);
  rig.bones[6].add(head);

  const anim = new Animator(rig, face, ride, look.outfit, outfit.stoop ?? 0, outfit.mood);
  let rage = 0;
  let rageWant = 0;

  return {
    root,
    body,
    head,
    anim,
    rig,
    triangles: made.geo.index!.count / 3,
    setDamage(level) {
      face.damage = level;
      face.paint();
    },
    setRage(on) {
      rageWant = on ? 1 : 0;
      anim.express(on ? 'scream' : null);
    },
    update(dt, state) {
      if (state) anim.state = state;
      rage += (rageWant - rage) * (1 - Math.exp(-5 * dt));
      mats.setTint(rage * 0.72);
      anim.update(dt);
      rig.swing(dt);
    },
    hold: (p, instant) => anim.hold(p, instant),
    play: (m, speed, instant) => anim.play(m, speed, instant),
    stop: () => anim.stop(),
    express: (e) => anim.express(e),
    talk(open) {
      face.talk = open;
    },
    lookAt: (x, y) => face.lookAt(x, y),
    aim(yaw) {
      rig.aim = yaw === null ? null : (yaw * 180) / Math.PI;
      rig.aimWeight = yaw === null ? 0 : 1;
    },
    steady(seed) {
      anim.steady(seed);
      face.steady(seed);
    },
    dispose() {
      face.dispose();
      mats.color.dispose();
      rig.skeleton.dispose();
    },
  };
}
