// One skeleton for all eight riders. Every bone rests with no rotation, arms out at an angle,
// legs straight. Poses are lists of plain numbers, so any two can be blended. Feet are always
// solved onto the board or skis and hands onto their targets, so a pose fits every body shape.

import * as THREE from 'three';
import type { Ride } from './cast';

// ---------- body measurements, in figure units: an average rider is about 1.9 tall ----------

export interface Build {
  shoulder: number; // shoulder joint, out from the middle
  chest: number; // half width
  chestDepth: number;
  waist: number;
  waistDepth: number;
  hip: number;
  hipDepth: number;
  belly: number; // how far the belly pushes forward
  arm: number; // thickness, 1 is average
  forearm: number;
  leg: number;
  legLen: number;
  armLen: number;
  torsoLen: number;
  neck: number; // thickness
  hand: number; // size
  foot: number;
  stance: number; // half the distance between board feet
}

export const AVERAGE: Build = {
  shoulder: 0.2, chest: 0.205, chestDepth: 0.145, waist: 0.17, waistDepth: 0.125, hip: 0.185, hipDepth: 0.14,
  belly: 0, arm: 1, forearm: 1, leg: 1, legLen: 1, armLen: 1, torsoLen: 1, neck: 1, hand: 1, foot: 1, stance: 0.27,
};

// ---------- bones ----------

export const BONES = [
  'gearL', 'gearR', 'hips', 'spine', 'chest', 'neck', 'head',
  'clavL', 'armL', 'foreL', 'handL', 'indexL', 'index2L', 'restL', 'rest2L', 'thumbL',
  'clavR', 'armR', 'foreR', 'handR', 'indexR', 'index2R', 'restR', 'rest2R', 'thumbR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  'poleL', 'poleR', 'prop',
  'tailA1', 'tailA2', 'tailA3', 'tailB1', 'tailB2', 'tailB3', 'tailC1', 'tailC2', 'tailC3',
] as const;
export type BoneName = (typeof BONES)[number];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<BoneName, number>;

const PARENT: Partial<Record<BoneName, BoneName>> = {
  spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  clavL: 'chest', armL: 'clavL', foreL: 'armL', handL: 'foreL', indexL: 'handL', index2L: 'indexL', restL: 'handL', rest2L: 'restL', thumbL: 'handL',
  clavR: 'chest', armR: 'clavR', foreR: 'armR', handR: 'foreR', indexR: 'handR', index2R: 'indexR', restR: 'handR', rest2R: 'restR', thumbR: 'handR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
  tailA2: 'tailA1', tailA3: 'tailA2', tailB2: 'tailB1', tailB3: 'tailB2', tailC2: 'tailC1', tailC3: 'tailC2',
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ANKLE = 0.13; // ankle height above the deck
export const ARM_DIR = { L: V(0.64, -0.768, 0).normalize(), R: V(-0.64, -0.768, 0).normalize() };

export interface TailSpec {
  slot: 'A' | 'B' | 'C';
  parent: BoneName;
  points: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; // at rest, in figure space
  stiff: number; // how hard it returns to its rest shape, per second
  drag: number;
  weight: number; // gravity
}

export interface Rest {
  at: Record<BoneName, THREE.Vector3>; // joint positions at rest, in figure space
  handEnd: { L: THREE.Vector3; R: THREE.Vector3 }; // middle of the palm
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
}

export function measure(b: Build, ride: Ride): Rest {
  const hipY = ANKLE + 0.76 * b.legLen;
  const ty = (y: number) => hipY + y * b.torsoLen;
  const at = {} as Record<BoneName, THREE.Vector3>;
  const thigh = 0.39 * b.legLen;
  const shin = 0.37 * b.legLen;
  at.hips = V(0, hipY + 0.03, 0);
  at.spine = V(0, ty(0.16), 0);
  at.chest = V(0, ty(0.31), 0);
  at.neck = V(0, ty(0.56), -0.01);
  at.head = V(0, ty(0.64), 0.005);
  const upper = 0.265 * b.armLen;
  const fore = 0.245 * b.armLen;
  const handEnd = {} as Rest['handEnd'];
  for (const s of ['L', 'R'] as const) {
    const k = s === 'L' ? 1 : -1;
    const d = ARM_DIR[s];
    at[`clav${s}`] = V(k * 0.05, ty(0.475), 0);
    at[`arm${s}`] = V(k * b.shoulder, ty(0.475), 0);
    at[`fore${s}`] = at[`arm${s}`].clone().addScaledVector(d, upper);
    at[`hand${s}`] = at[`fore${s}`].clone().addScaledVector(d, fore);
    const h = at[`hand${s}`];
    const g = 0.085 * b.hand;
    handEnd[s] = h.clone().addScaledVector(d, g * 0.75);
    at[`index${s}`] = h.clone().addScaledVector(d, g * 1.15).add(V(0, 0, 0.036 * b.hand));
    at[`index2${s}`] = at[`index${s}`].clone().addScaledVector(d, g * 0.55);
    at[`rest${s}`] = h.clone().addScaledVector(d, g * 1.15).add(V(0, 0, -0.02 * b.hand));
    at[`rest2${s}`] = at[`rest${s}`].clone().addScaledVector(d, g * 0.55);
    at[`thumb${s}`] = h.clone().addScaledVector(d, g * 0.35).add(V(0, 0, 0.042 * b.hand));
    at[`thigh${s}`] = V(k * b.hip * 0.52, hipY, 0);
    at[`shin${s}`] = V(k * b.hip * 0.52, hipY - thigh, 0);
    at[`foot${s}`] = V(k * b.hip * 0.52, ANKLE, 0);
    at[`pole${s}`] = V(0, 0, 0);
  }
  at.prop = V(0, 0, 0);
  const ski = ride === 'skis';
  at.gearL = V(ski ? 0.12 : 0, 0, 0);
  at.gearR = V(ski ? -0.12 : 0, 0, 0);
  for (const t of ['A', 'B', 'C'] as const) for (const i of [1, 2, 3] as const) at[`tail${t}${i}`] = V(0, 0, 0);
  return { at, handEnd, thigh, shin, upper, fore };
}

// ---------- poses ----------
// Angles are degrees. Distances are figure units. In "body" space x is the rider's left,
// y is up and z is forward. Hands: x is out to that hand's own side.

const ARM = ['x', 'y', 'z', 'px', 'py', 'pz', 'twist', 'flex', 'fan', 'index', 'rest', 'thumb', 'gear', 'gx', 'gy', 'gz', 'shrug'] as const;
const CORE = [
  'hipX', 'hipY', 'hipZ', 'hipPitch', 'hipYaw', 'hipRoll',
  'spinePitch', 'spineYaw', 'spineRoll', 'chestPitch', 'chestYaw', 'chestRoll', 'headPitch', 'headYaw', 'headRoll',
  'gearX', 'gearY', 'gearZ', 'gearPitch', 'gearYaw', 'gearRoll',
  'skiSpread', 'skiWedge', 'skiScissor', 'skiCross',
  'kneeOut', 'tumblePitch', 'tumbleYaw', 'tumbleRoll', 'rise',
  'polePitch', 'poleOut', 'stickX', 'stickY', 'stickZ', 'stickPitch', 'stickYaw', 'stickRoll', 'twoHands', 'prop',
] as const;
type Core = (typeof CORE)[number];
type ArmKey = (typeof ARM)[number];
export type Channel = Core | `${ArmKey}L` | `${ArmKey}R`;
export const CHANNELS: Channel[] = [...CORE, ...ARM.map((a) => `${a}L` as const), ...ARM.map((a) => `${a}R` as const)];
const SLOT = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<Channel, number>;
export type PoseSpec = Partial<Record<Channel, number>>;
export type Pose = Float32Array;

export function toPose(...layers: PoseSpec[]): Pose {
  const p = new Float32Array(CHANNELS.length);
  for (const l of layers) for (const k in l) p[SLOT[k as Channel]] = l[k as Channel]!;
  return p;
}
export function blend(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
export function addTo(p: Pose, c: Channel, v: number): void {
  p[SLOT[c]] += v;
}
export function getFrom(p: Pose, c: Channel): number {
  return p[SLOT[c]];
}
export function setIn(p: Pose, c: Channel, v: number): void {
  p[SLOT[c]] = v;
}

// ---------- solving a pose onto the bones ----------

const RAD = Math.PI / 180;
const qx = new THREE.Quaternion();
const eul = new THREE.Euler();
function euler(q: THREE.Quaternion, pitch: number, yaw: number, roll: number): THREE.Quaternion {
  return q.setFromEuler(eul.set(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ'));
}

const mB = new THREE.Matrix4();
function basis(q: THREE.Quaternion, x: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion {
  const y = new THREE.Vector3().crossVectors(z, x);
  return q.setFromRotationMatrix(mB.makeBasis(x, y, z));
}

// Two bones from a to c with the joint pushed toward the pole. Returns both directions and the hinge.
function bend(a: THREE.Vector3, c: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
  const d = c.clone().sub(a);
  const len = Math.max(Math.abs(l1 - l2) + 0.02, Math.min(d.length(), (l1 + l2) * 0.998));
  d.normalize();
  const hinge = new THREE.Vector3().crossVectors(pole, d);
  if (hinge.lengthSq() < 1e-6) hinge.crossVectors(new THREE.Vector3(0.1, 0.2, 1), d);
  hinge.normalize();
  const out = new THREE.Vector3().crossVectors(d, hinge).normalize(); // points at the pole side
  const cos = (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const mid = a.clone().addScaledVector(d, l1 * cos).addScaledVector(out, l1 * sin);
  const end = a.clone().addScaledVector(d, len);
  return { mid, end, hinge, d1: mid.clone().sub(a).normalize(), d2: end.clone().sub(mid).normalize() };
}

const FRONT = V(0, 0, 1);
const BACK = V(0, 0, -1);
const DOWN = V(0, -1, 0);
const bindArm = {
  L: basis(new THREE.Quaternion(), ARM_DIR.L, V(0, 0, 0).crossVectors(ARM_DIR.L, FRONT).normalize()).invert(),
  R: basis(new THREE.Quaternion(), ARM_DIR.R, V(0, 0, 0).crossVectors(ARM_DIR.R, FRONT).normalize()).invert(),
};
const bindLeg = basis(new THREE.Quaternion(), DOWN, V(0, 0, 0).crossVectors(DOWN, BACK).normalize()).invert();

export class Rig {
  readonly bones: THREE.Bone[] = [];
  readonly skeleton: THREE.Skeleton;
  readonly top = new THREE.Group(); // tumbling pivot: holds every bone
  private q: THREE.Quaternion[] = BONES.map(() => new THREE.Quaternion()); // in figure space
  private p: THREE.Vector3[] = BONES.map(() => new THREE.Vector3());
  private tails: Tail[] = [];
  aim: number | null = null; // turn the upper body toward this heading, degrees from straight ahead
  aimWeight = 0;
  glance: [yaw: number, pitch: number] = [0, 0]; // degrees added to the head on top of any pose, for staged scenes
  lieUp = 0;
  readonly gearTurn = new THREE.Quaternion(); // the board or skis as a pair, in figure space
  readonly gearAt = new THREE.Vector3();

  constructor(readonly rest: Rest, readonly build: Build, readonly ride: Ride, readonly stick: boolean) {
    for (const n of BONES) {
      const b = new THREE.Bone();
      b.name = n;
      this.bones.push(b);
    }
    for (const n of BONES) {
      const par = PARENT[n];
      if (par) this.bones[B[par]].add(this.bones[B[n]]);
      else this.top.add(this.bones[B[n]]);
    }
    // Bind matrices are only offsets, because no bone is rotated at rest.
    this.skeleton = new THREE.Skeleton(
      this.bones,
      BONES.map((n) => new THREE.Matrix4().makeTranslation(-rest.at[n].x, -rest.at[n].y, -rest.at[n].z)),
    );
    for (const n of BONES) {
      const par = PARENT[n];
      this.bones[B[n]].position.copy(rest.at[n]);
      if (par) this.bones[B[n]].position.sub(rest.at[par]);
    }
  }

  addTail(t: TailSpec): void {
    this.tails.push(new Tail(this, t));
  }
  resetTails(): void {
    for (const t of this.tails) t.ready = false;
  }

  // Where a point that is fixed to a bone at rest ends up now, in figure space.
  now(bone: BoneName, restPoint: THREE.Vector3): THREE.Vector3 {
    return restPoint.clone().sub(this.rest.at[bone]).applyQuaternion(this.q[B[bone]]).add(this.p[B[bone]]);
  }
  turn(bone: BoneName): THREE.Quaternion {
    return this.q[B[bone]];
  }

  // Sets a bone from its figure space rotation. Its position follows from its parent.
  private set(n: BoneName, q: THREE.Quaternion, move?: THREE.Vector3): void {
    const i = B[n];
    this.q[i].copy(q);
    const par = PARENT[n];
    const bone = this.bones[i];
    if (par) {
      const j = B[par];
      this.p[i].copy(this.rest.at[n]).sub(this.rest.at[par]).applyQuaternion(this.q[j]).add(this.p[j]);
      bone.quaternion.copy(qx.copy(this.q[j]).invert().multiply(q));
    } else {
      this.p[i].copy(move!);
      bone.position.copy(move!);
      bone.quaternion.copy(q);
    }
  }
  private turnBy(n: BoneName, local: THREE.Quaternion): void {
    this.set(n, this.q[B[PARENT[n]!]].clone().multiply(local));
  }

  apply(pose: Pose): void {
    const g = (c: Channel) => pose[SLOT[c]];
    const r = this.rest;
    const board = this.ride === 'board';
    const q = new THREE.Quaternion();

    // Spine.
    const stand = (ANKLE + 0.76 * this.build.legLen) + 0.03;
    const hipQ = euler(new THREE.Quaternion(), g('hipPitch'), g('hipYaw'), g('hipRoll'));
    // Sideways on a board, so "forward" for the hips is across it.
    const hx = g('hipX');
    const hz = g('hipZ');
    this.set('hips', hipQ, V(board ? -hz : hx, stand + g('hipY') * this.build.legLen, board ? hx : hz));
    let sy = g('spineYaw');
    let cy = g('chestYaw');
    let hy = g('headYaw');
    if (this.aim !== null && this.aimWeight > 0) {
      let need = this.aim - g('hipYaw');
      need = ((((need + 180) % 360) + 360) % 360) - 180;
      need = Math.max(-115, Math.min(115, need));
      sy += (need * 0.45 - sy) * this.aimWeight;
      cy += (need * 0.45 - cy) * this.aimWeight;
      hy += (need * 0.1 - hy) * this.aimWeight;
    }
    hy += this.glance[0];
    const hp = g('headPitch') + this.glance[1];
    this.turnBy('spine', euler(q, g('spinePitch'), sy, g('spineRoll')));
    this.turnBy('chest', euler(q, g('chestPitch'), cy, g('chestRoll')));
    this.turnBy('neck', euler(q, hp * 0.4, hy * 0.4, g('headRoll') * 0.4));
    this.turnBy('head', euler(q, hp * 0.6, hy * 0.6, g('headRoll') * 0.6));
    // People keep their eyes level when the body tips, so take most of that tilt back out.
    eul.setFromQuaternion(this.q[B.head], 'YXZ');
    const tilt = g('headRoll') * RAD;
    if (Math.abs(eul.z) < 1.2) this.set('head', q.setFromEuler(eul.set(eul.x, eul.y, tilt + (eul.z - tilt) * 0.35, 'YXZ')).clone());

    // Board or skis.
    const gearQ = euler(new THREE.Quaternion(), g('gearPitch'), g('gearYaw'), g('gearRoll'));
    const gearP = V(g('gearX'), g('gearY'), g('gearZ'));
    // Short arms, big belly? Then the board comes up to meet the hand.
    for (const s of ['L', 'R'] as const) {
      const c = (n: ArmKey) => g(`${n}${s}` as Channel);
      if (c('gear') < 0.01) continue;
      const shoulder = this.now('chest', r.at[`arm${s}`]);
      const gap = V(c('gx'), c('gy'), c('gz')).applyQuaternion(gearQ).add(gearP).sub(shoulder);
      const far = gap.length() - (r.upper + r.fore) * 0.97 - r.handEnd[s].distanceTo(r.at[`hand${s}`]);
      if (far > 0) gearP.addScaledVector(gap.normalize(), -far * c('gear'));
    }
    this.gearTurn.copy(gearQ);
    this.gearAt.copy(gearP);
    const sole = {} as Record<'L' | 'R', THREE.Vector3>;
    const footQ = {} as Record<'L' | 'R', THREE.Quaternion>;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      if (board) {
        this.set(`gear${s}`, gearQ, gearP);
        footQ[s] = gearQ.clone().multiply(euler(q, 0, -90 + k * 12, 0));
        sole[s] = V(0, 0, k * this.build.stance).applyQuaternion(gearQ).add(gearP);
      } else {
        const sq = gearQ.clone().multiply(euler(q, k * g('skiScissor'), -k * g('skiWedge') - k * g('skiCross'), 0));
        const at = V(k * (0.12 + g('skiSpread')), 0, k * g('skiScissor') * -0.004).applyQuaternion(gearQ).add(gearP);
        this.set(`gear${s}`, sq, at);
        footQ[s] = sq;
        sole[s] = at;
      }
    }

    // Legs: from the hip joint down to the boot, which never leaves the gear.
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      const ankle = V(0, ANKLE, -0.02).applyQuaternion(footQ[s]).add(sole[s]);
      const hip = this.now('hips', r.at[`thigh${s}`]);
      const pole = V(0, 0.15, 1).applyQuaternion(footQ[s]).addScaledVector(V(k, 0, 0).applyQuaternion(hipQ), g('kneeOut') + (board ? 0.25 : 0.05));
      pole.addScaledVector(V(0, 0, 1).applyQuaternion(hipQ), 0.35);
      const b = bend(hip, ankle, r.thigh, r.shin, pole);
      this.set(`thigh${s}`, basis(new THREE.Quaternion(), b.d1, b.hinge).multiply(bindLeg));
      this.set(`shin${s}`, basis(new THREE.Quaternion(), b.d2, b.hinge).multiply(bindLeg));
      this.set(`foot${s}`, footQ[s]);
      // When a leg cannot reach, the boot still stays on the gear.
      const foot = this.bones[B[`foot${s}`]];
      const par = B[`shin${s}`];
      foot.position.copy(ankle).sub(this.p[par]).applyQuaternion(qx.copy(this.q[par]).invert());
      this.p[B[`foot${s}`]].copy(ankle);
    }

    // A stick held in both hands, for the rider who thinks this is hockey.
    const chestQ = this.q[B.chest];
    const chestP = this.p[B.chest];
    let stickQ: THREE.Quaternion | null = null;
    const stickP = new THREE.Vector3();
    if (this.stick) {
      stickQ = chestQ.clone().multiply(euler(q, g('stickPitch'), g('stickYaw'), g('stickRoll')));
      stickP.set(g('stickX'), g('stickY'), g('stickZ')).applyQuaternion(chestQ).add(chestP);
    }

    // Arms.
    const reach = r.upper + r.fore;
    for (const s of ['L', 'R'] as const) {
      const k = s === 'L' ? 1 : -1;
      const c = (n: ArmKey) => g(`${n}${s}` as Channel);
      this.turnBy(`clav${s}`, euler(q, 0, 0, k * c('shrug')));
      const shoulder = this.now(`clav${s}`, r.at[`arm${s}`]);
      const target = V(k * c('x'), c('y'), c('z')).multiplyScalar(reach).applyQuaternion(chestQ).add(shoulder);
      const palm = r.handEnd[s].clone().sub(r.at[`hand${s}`]).length();
      if (c('gear') > 0.001) {
        const on = V(c('gx'), c('gy'), c('gz')).applyQuaternion(gearQ).add(gearP);
        on.addScaledVector(on.clone().sub(shoulder).normalize(), -palm);
        target.lerp(on, c('gear'));
      }
      if (stickQ && g('twoHands') > 0.001) {
        const on = V(0, s === 'R' ? 0.16 : 0.52, 0).applyQuaternion(stickQ).add(stickP);
        on.addScaledVector(on.clone().sub(shoulder).normalize(), -palm * 0.8);
        target.lerp(on, g('twoHands'));
      }
      const pole = V(k * c('px'), c('py'), c('pz')).applyQuaternion(chestQ);
      const b = bend(shoulder, target, r.upper, r.fore, pole);
      this.set(`arm${s}`, basis(new THREE.Quaternion(), b.d1, b.hinge).multiply(bindArm[s]));
      const foreQ = basis(new THREE.Quaternion(), b.d2, b.hinge).multiply(bindArm[s]);
      this.set(`fore${s}`, foreQ);
      const wrist = new THREE.Quaternion().setFromAxisAngle(ARM_DIR[s], k * c('twist') * RAD);
      wrist.multiply(new THREE.Quaternion().setFromAxisAngle(FRONT, -k * c('flex') * RAD));
      wrist.multiply(new THREE.Quaternion().setFromAxisAngle(V(ARM_DIR[s].y, -ARM_DIR[s].x, 0), -k * c('fan') * RAD));
      this.turnBy(`hand${s}`, wrist);
      for (const [n, curl] of [[`index${s}`, c('index')], [`index2${s}`, c('index')], [`rest${s}`, c('rest')], [`rest2${s}`, c('rest')]] as [BoneName, number][]) {
        this.turnBy(n, q.setFromAxisAngle(FRONT, -k * curl * (n.includes('2') ? 105 : 80) * RAD));
      }
      const tq = new THREE.Quaternion().setFromAxisAngle(FRONT, -k * c('thumb') * 62 * RAD);
      tq.multiply(new THREE.Quaternion().setFromAxisAngle(V(ARM_DIR[s].y, -ARM_DIR[s].x, 0), k * ((1 - c('thumb')) * 20 - c('thumb') * 105) * RAD));
      this.turnBy(`thumb${s}`, tq);

      // Poles hang from the fist and trail behind.
      if (!this.stick) {
        const flat = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (g('hipYaw') + sy * 0.5) * RAD);
        const pq = flat.multiply(euler(q, g('polePitch'), 0, k * g('poleOut')));
        this.set(`pole${s}`, pq, this.now(`hand${s}`, r.handEnd[s]));
      }
    }
    // With one hand free, the stick goes wherever the other hand takes it.
    if (stickQ) {
      const loose = this.now('handR', r.handEnd.R).lerp(this.now('handL', r.handEnd.L), g('gearR') * (1 - g('gearL')));
      loose.sub(V(0, 0.16, 0).applyQuaternion(stickQ));
      stickP.lerp(loose, 1 - g('twoHands'));
      this.set('poleR', stickQ, stickP);
      this.set('poleL', stickQ, stickP);
    }
    // A prop sits in the right hand.
    const show = g('prop') > 0.5;
    this.set('prop', this.q[B.handR], this.now('handR', r.handEnd.R));
    this.bones[B.prop].scale.setScalar(show ? 1 : 0.0001);

    // Tumbling turns the whole rider about the middle of the body.
    const pivot = V(0, 0.75, 0);
    euler(this.top.quaternion, g('tumblePitch'), g('tumbleYaw'), g('tumbleRoll'));
    this.top.position.copy(pivot).sub(pivot.applyQuaternion(this.top.quaternion));
    // A big head or a wide back needs more room to lie down.
    this.top.position.y += g('rise') + Math.abs(Math.sin(g('tumblePitch') * RAD)) * this.lieUp;
  }

  // Hair, scarves and bags: run after the rider is in place in the world.
  swing(dt: number): void {
    for (const t of this.tails) t.step(dt);
  }

  tailState(slot: TailSpec['slot'], i: number): { q: THREE.Quaternion; p: THREE.Vector3; bone: THREE.Bone } {
    const k = B[`tail${slot}${i as 1 | 2 | 3}`];
    return { q: this.q[k], p: this.p[k], bone: this.bones[k] };
  }
  world(out: THREE.Matrix4): THREE.Matrix4 {
    this.top.updateWorldMatrix(true, false);
    return out.copy(this.top.matrixWorld);
  }
}

// A three piece chain that lags behind the body.
class Tail {
  ready = false;
  private pts = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  private old = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  private anchor = V(0, 0, 0);
  private len: number[];
  private m = new THREE.Matrix4();
  private inv = new THREE.Matrix4();
  constructor(private rig: Rig, private spec: TailSpec) {
    this.len = [0, 1, 2].map((i) => spec.points[i].distanceTo(spec.points[i + 1]));
    // The chain rests along its own points, so move its bones there.
    for (const i of [1, 2, 3] as const) {
      const n = `tail${spec.slot}${i}` as BoneName;
      rig.rest.at[n].copy(spec.points[i - 1]);
      const k = B[n];
      rig.skeleton.boneInverses[k].makeTranslation(-spec.points[i - 1].x, -spec.points[i - 1].y, -spec.points[i - 1].z);
      rig.bones[k].position.copy(spec.points[i - 1]);
      if (i > 1) rig.bones[k].position.sub(spec.points[i - 2]);
    }
  }
  step(dt: number): void {
    const { rig, spec } = this;
    rig.world(this.m);
    this.inv.copy(this.m).invert();
    const scale = this.m.getMaxScaleOnAxis();
    const rest = spec.points.map((p) => rig.now(spec.parent, p));
    const goal = rest.map((p) => p.clone().applyMatrix4(this.m));
    // Most of the ride's own motion is carried along. The rest reads as wind.
    const moved = goal[0].clone().sub(this.anchor);
    this.anchor.copy(goal[0]);
    if (this.ready && moved.length() < 4) {
      moved.multiplyScalar(0.9);
      for (let i = 0; i < 3; i++) {
        this.pts[i].add(moved);
        this.old[i].add(moved);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        this.pts[i].copy(goal[i + 1]);
        this.old[i].copy(goal[i + 1]);
      }
      this.ready = true;
    }
    const h = Math.min(dt, 1 / 30);
    let from = goal[0];
    for (let i = 0; i < 3; i++) {
      const p = this.pts[i];
      const v = p.clone().sub(this.old[i]).multiplyScalar(Math.exp(-spec.drag * h));
      if (v.length() > 0.3) v.setLength(0.3);
      this.old[i].copy(p);
      p.add(v);
      p.y -= spec.weight * h * h;
      p.lerp(goal[i + 1], 1 - Math.exp(-spec.stiff * h));
      const d = p.clone().sub(from);
      if (d.lengthSq() < 1e-9) d.set(0, -1, 0);
      p.copy(from).add(d.setLength(this.len[i] * scale));
      from = p;
    }
    // Back to figure space, one bone at a time.
    const local = [rest[0], ...this.pts.map((p) => p.clone().applyMatrix4(this.inv))];
    const parentQ = rig.turn(spec.parent);
    const prev = new THREE.Quaternion();
    for (let i = 1; i <= 3; i++) {
      const { q, p, bone } = rig.tailState(spec.slot, i);
      const was = spec.points[i].clone().sub(spec.points[i - 1]).normalize().applyQuaternion(parentQ);
      const is = local[i].clone().sub(local[i - 1]).normalize();
      q.setFromUnitVectors(was, is).multiply(parentQ);
      p.copy(local[i - 1]);
      if (i === 1) {
        bone.position.copy(p);
        bone.quaternion.copy(q);
      } else {
        bone.quaternion.copy(prev.invert().multiply(q));
      }
      prev.copy(q);
    }
  }
}
