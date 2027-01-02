// Plays poses and moves on a rider. Poses blend into each other on their own, moves play on top.

import { Clip, Ease, MoveName, POSES, PoseDef, PoseName, moveFor, poseLayers } from './poses';
import { CHANNELS, Channel, Pose, PoseSpec, Rig, addTo, blend, getFrom, setIn, toPose } from './rig';
import type { OutfitId, Ride } from './cast';
import { EXPRESSIONS, Expression, Face } from './face';
import { clamp } from './sculpt';

// What the game knows about a rider each frame. Leave out anything that does not apply.
export interface RideState {
  lean?: number; // -1 to 1, the same sign as the sim: above zero is a right turn
  tuck?: number; // 0 to 1
  crouch?: number; // 0 to 1, loading a jump
  brake?: number; // 0 to 1
  speed?: number; // meters per second
  air?: boolean;
  spin?: number; // turning in the air: below zero is left, above zero is right
  flip?: number; // anything but zero tucks the rider into a ball
  tip?: number; // losing balance on a rail: -1 falls left, 1 falls right
  pose?: PoseName | null; // hold this pose no matter what, for grabs, grinds and so on
}

const EASE: Record<Ease, (x: number) => number> = {
  line: (x) => x,
  in: (x) => x * x,
  out: (x) => 1 - (1 - x) * (1 - x),
  both: (x) => x * x * (3 - 2 * x),
  snap: (x) => 1 - Math.pow(1 - x, 4),
};

export class Animator {
  private poses = new Map<string, Pose>();
  private now: Pose;
  private target: Pose;
  private out: Pose;
  private from: Pose;
  private keyA: Pose;
  private keyB: Pose;
  private fade = 1;
  private clip: Clip | null = null;
  private clipTime = 0;
  private speed = 1;
  private clock = Math.random() * 10;
  private held: PoseName | null = null;
  private smooth = { lean: 0, tuck: 0, crouch: 0, brake: 0 };
  private chosen: Expression | null = null;
  state: RideState = {};
  move: MoveName | null = null;

  constructor(private rig: Rig, private face: Face, private ride: Ride, private who: OutfitId, private stoop: number, private rest: Expression) {
    for (const n in POSES) {
      const p = toPose(...poseLayers(POSES[n as PoseName] as PoseDef, ride));
      addTo(p, 'spinePitch', stoop * 0.5);
      addTo(p, 'chestPitch', stoop * 0.5);
      addTo(p, 'headPitch', -stoop);
      this.poses.set(n, p);
    }
    this.now = this.poses.get('ride')!.slice();
    this.target = this.now.slice();
    this.out = this.now.slice();
    this.from = this.now.slice();
    this.keyA = this.now.slice();
    this.keyB = this.now.slice();
    face.set(rest, true);
    rig.apply(this.now);
  }

  steady(seed: number): void {
    this.clock = (seed * 3.7) % 10;
  }

  // Hold a pose until told otherwise. Null goes back to riding. Instant skips the blend.
  hold(name: PoseName | null, instant = false): void {
    this.held = name;
    if (instant) {
      this.pickTarget();
      this.now.set(this.target);
      this.out.set(this.target);
      this.fade = 1;
      this.rig.resetTails();
    }
  }

  /** Instant skips the blend, for a move that starts on a cut. */
  play(name: MoveName, speed = 1, instant = false): void {
    this.startFade();
    this.move = name;
    this.clip = moveFor(name, this.who);
    if (instant) {
      this.fade = 1;
      this.face.set(this.chosen ?? this.clip.face?.[0][1] ?? this.rest, true);
    }
    this.clipTime = 0;
    this.speed = speed;
  }
  stop(): void {
    if (!this.clip) return;
    this.startFade();
    this.clip = null;
    this.move = null;
  }
  private startFade(): void {
    this.from.set(this.out);
    for (const c of ['tumblePitch', 'tumbleYaw', 'tumbleRoll'] as Channel[]) {
      const v = getFrom(this.from, c);
      setIn(this.from, c, v - Math.round(v / 360) * 360);
    }
    this.fade = 0;
  }
  // Seconds until the blow lands, for the fight code.
  hitTime(name: MoveName): number {
    return moveFor(name, this.who).hit ?? 0;
  }
  lengthOf(name: MoveName): number {
    return moveFor(name, this.who).keys.at(-1)![0];
  }
  get busy(): boolean {
    return this.clip !== null;
  }

  // A fixed expression. Null lets poses and moves decide.
  express(e: Expression | null): void {
    this.chosen = e;
  }

  private pickTarget(): { face: Expression; rate: number } {
    const s = this.state;
    const P = (n: PoseName) => this.poses.get(n)!;
    const name = this.held ?? s.pose ?? null;
    if (name) {
      const d: PoseDef = POSES[name];
      this.target.set(P(name));
      return { face: d.face ?? this.rest, rate: d.rate ?? 12 };
    }
    if (s.air) {
      const d = POSES.air;
      this.target.set(P('air'));
      const spin = clamp(s.spin ?? 0, -1, 1);
      if (spin) blend(this.target, this.target, P(spin < 0 ? 'spinLeft' : 'spinRight'), Math.abs(spin));
      if (s.flip) blend(this.target, this.target, P('flip'), clamp(Math.abs(s.flip)));
      return { face: s.flip ? 'scream' : spin ? 'focus' : 'grin', rate: d.rate };
    }
    const m = this.smooth;
    this.target.set(P('ride'));
    if (m.lean) blend(this.target, this.target, P(m.lean < 0 ? 'carveLeft' : 'carveRight'), Math.abs(m.lean));
    if (m.tuck > 0.001) blend(this.target, this.target, P('tuck'), m.tuck * (1 - Math.abs(m.lean) * 0.4));
    if (m.brake > 0.001) blend(this.target, this.target, P('brake'), m.brake);
    if (m.crouch > 0.001) blend(this.target, this.target, P('crouch'), m.crouch);
    const busy = Math.max(Math.abs(m.lean), m.tuck, m.crouch);
    return { face: m.brake > 0.5 ? 'hurt' : busy > 0.5 ? 'focus' : this.rest, rate: 22 };
  }

  update(dt: number): void {
    const s = this.state;
    const m = this.smooth;
    this.clock += dt;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    m.lean += (clamp(s.lean ?? 0, -1, 1) - m.lean) * ease(12);
    m.tuck += (clamp(s.tuck ?? 0) - m.tuck) * ease(9);
    m.crouch += (clamp(s.crouch ?? 0) - m.crouch) * ease(20);
    m.brake += (clamp(s.brake ?? 0) - m.brake) * ease(12);
    const want = this.pickTarget();
    blend(this.now, this.now, this.target, ease(want.rate));
    this.out.set(this.now);
    let face = want.face;

    // A move overrides the channels it names, key by key.
    if (this.clip) {
      const c = this.clip;
      const len = c.keys.at(-1)![0];
      this.clipTime += dt * this.speed;
      let t = this.clipTime;
      if (c.loop) t %= len;
      if (t >= len && !c.hold) {
        this.clip = null;
        this.move = null;
      } else {
        t = Math.min(t, len);
        let i = 0;
        while (i < c.keys.length - 2 && t >= c.keys[i + 1][0]) i++;
        const a = c.keys[i];
        const b = c.keys[i + 1];
        const u = clamp((t - a[0]) / (b[0] - a[0]));
        this.key(this.keyA, a[1], c[this.ride]?.[i]);
        this.key(this.keyB, b[1], c[this.ride]?.[i + 1]);
        blend(this.out, this.keyA, this.keyB, EASE[b[2] ?? 'both'](u));
        for (const [at, e] of c.face ?? []) if (t >= at) face = e;
      }
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 0.11);
      blend(this.out, this.from, this.out, EASE.both(this.fade));
    }
    this.alive(s.speed ?? 0);
    this.rig.apply(this.out);
    this.face.set(this.chosen ?? face);
    this.face.update(dt);
  }

  private key(out: Pose, spec: PoseSpec, extra?: PoseSpec | null): void {
    out.set(this.now);
    for (const layer of [spec, extra]) {
      if (!layer) continue;
      for (const k in layer) setIn(out, k as Channel, layer[k as Channel]!);
      // Moves are written for a straight back. Keep the rider's own stoop.
      if (this.stoop) {
        if (layer.spinePitch !== undefined) addTo(out, 'spinePitch', this.stoop * 0.5);
        if (layer.chestPitch !== undefined) addTo(out, 'chestPitch', this.stoop * 0.5);
        if (layer.headPitch !== undefined) addTo(out, 'headPitch', -this.stoop);
      }
    }
  }

  // Breathing at rest, chatter over the snow at speed. Nobody is ever perfectly still.
  private alive(speed: number): void {
    const t = this.clock;
    const p = this.out;
    const breath = Math.sin(t * 2.1);
    addTo(p, 'chestPitch', breath * 1.2);
    addTo(p, 'shrugL', breath * 1.6);
    addTo(p, 'shrugR', breath * 1.6);
    addTo(p, 'yL', breath * 0.012);
    addTo(p, 'yR', breath * 0.012);
    const tip = this.state.tip ?? 0;
    if (tip) {
      // Arms windmill harder the closer the rider is to falling off.
      const wild = tip * tip;
      const w = Math.sin(t * 17) * wild;
      addTo(p, 'spineRoll', this.ride === 'board' ? 0 : tip * 26);
      addTo(p, 'spinePitch', this.ride === 'board' ? tip * 24 : 0);
      addTo(p, 'yL', w * 0.6 + tip * 0.3);
      addTo(p, 'yR', -w * 0.6 - tip * 0.3);
    }
    const k = this.state.air ? 0 : clamp(speed / 30);
    if (k > 0) {
      const a = Math.sin(t * 31) * 0.6 + Math.sin(t * 47.3) * 0.4;
      const b = Math.sin(t * 9.1) * 0.6 + Math.sin(t * 13.7) * 0.4;
      addTo(p, 'hipY', (a * 0.007 + b * 0.014) * k);
      addTo(p, 'headPitch', -a * 0.9 * k);
      addTo(p, 'yL', (b * 0.05 + a * 0.014) * k);
      addTo(p, 'yR', (-b * 0.05 + a * 0.014) * k);
    }
  }

  get channels(): readonly Channel[] {
    return CHANNELS;
  }
  get pose(): Pose {
    return this.out;
  }
}
export { EXPRESSIONS };
