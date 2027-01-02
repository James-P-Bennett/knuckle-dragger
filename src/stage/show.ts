// Draws a staged scene with the game's own riders, fights and sounds. The picture moves in fixed
// steps of a sixtieth of a second, so the same second of a scene always looks the same.
//
//   const show = new Show(scene, sound, lines);
//   show.start(COLD_OPEN);      // from the top, and again to replay
//   show.step(camera);          // one sixtieth of a second
//   show.seek(1.5, camera);     // straight to a moment, without sound

import type * as THREE from 'three';
import { CAST } from '../art/cast';
import { MAX_DAMAGE, withQuality } from '../art/character';
import { FightView, type Bout } from '../fight-view';
import type { PlayerSound } from '../game-audio';
import { ItemView } from '../item-view';
import { RiderView } from '../rider-view';
import { locked } from '../sim/fight';
import type { ItemEvent } from '../sim/items';
import { NO_INPUT } from '../sim/rider';
import { aimCamera, shotAt } from './camera';
import { type Lines, mumble } from './lines';
import { type Actor, Play, STEP } from './play';
import { Powder } from './powder';
import type { Cue, Shot, StageScene } from './scene';

export const FRAME = 1 / 60;
const SETTLE = 40; // frames in which poses, tails and faces come to rest before the scene starts

const memberOf = (id: string) => CAST.find((c) => c.id === id)!;
/** The line, or stretch of made up talking, this cue starts. */
const speaks = (c: Cue): boolean => c.line !== undefined || c.mouth !== undefined;

export class Show {
  play!: Play;
  /** The cameras, a copy, so they can be moved while framing a shot. */
  shots: Shot[] = [];
  private views: RiderView[] = [];
  private fights!: FightView;
  private items: ItemView;
  private bruises: number[] = [];
  private heads: [number, number][] = []; // where each head is turned to
  private powder: Powder | null = null;
  private quiet = false;
  private cue = 0;
  private cues: Cue[] = [];
  private posed = new Set<Actor>();

  constructor(private scene: THREE.Scene, private sound: PlayerSound, private lines: Lines) {
    this.items = new ItemView(scene);
  }

  get time(): number {
    return this.play.time;
  }
  get shot(): Shot {
    return shotAt(this.shots, this.time);
  }

  start(def: StageScene, keepShots = false): void {
    this.clear();
    this.play = new Play(def);
    if (!keepShots) this.shots = structuredClone(def.shots);
    this.cues = [...(def.cues ?? [])].sort((a, b) => a.at - b.at);
    this.cue = 0;
    this.posed.clear();
    this.powder = new Powder(this.scene);
    // While skipping ahead nothing may be heard, so the fights get a mute stand in.
    const audio = this.sound.audio;
    this.fights = new FightView({ event: (...a: Parameters<typeof audio.event>) => (this.quiet ? undefined : audio.event(...a)) } as typeof audio);
    this.views = withQuality(def.close === false ? 'race' : 'close', () => this.play.actors.map((a) => new RiderView(this.scene, memberOf(a.def.who))));
    this.heads = this.play.actors.map(() => [0, 0]);
    this.bruises = this.play.actors.map((a) => a.def.damage ?? 0);
    this.views.forEach((v, i) => {
      v.ch.steady(i + 1);
      v.ch.setDamage(this.bruises[i]);
    });
    // Everyone settles into their first pose, and only then do the moves and lines of the first moment start.
    this.runCues(true);
    for (let i = 0; i < SETTLE; i++) this.pose();
    this.cue = 0;
    this.runCues(false);
  }

  /** One sixtieth of a second. False when the scene is over. */
  step(camera: THREE.PerspectiveCamera): boolean {
    if (this.play.done) return false;
    const { play, powder, sound } = this;
    for (let t = 0; t < FRAME - 1e-9; t += STEP) {
      play.step();
      for (const d of play.duels) {
        if (d.f.events.length) {
          this.fights.step(this.bout(d), () => {});
          this.hurt(d);
        }
        if (locked(d.f)) for (const a of [d.a, d.b]) powder!.plow(a.sim);
      }
      for (const e of play.items.events) this.itemEvent(e);
      for (const a of play.actors) {
        powder!.step(a.sim, a.input.brake);
        if (!this.quiet) sound.audio.riderEvents(a.sim, memberOf(a.def.who).ride, a.sim.pos);
      }
    }
    // After the clock has moved, so a pose that starts on a cut is there in the first picture of it.
    this.runCues(false);
    this.pose();
    this.frame(camera);
    powder!.update(FRAME, camera.position);
    return true;
  }

  /** Put the camera where the numbers say. Also after changing them. */
  frame(camera: THREE.PerspectiveCamera): void {
    aimCamera(camera, this.shot, this.play);
    camera.updateMatrixWorld();
  }

  seek(t: number, camera: THREE.PerspectiveCamera): void {
    this.quiet = true;
    this.start(this.play.scene, true);
    this.frame(camera);
    while (this.time < t - STEP / 2 && this.step(camera));
    this.quiet = false;
  }

  /** The fight code counts bruises from a clean face, a scene may start with some. */
  private hurt(d: Play['duels'][number]): void {
    if (!d.f.events.includes('hit')) return;
    const down = d.f.events.includes('knockdown');
    const a = (down ? d.f.loser === 0 : d.f.attacker === 1) ? d.a : d.b;
    const i = this.play.actors.indexOf(a);
    this.bruises[i] = Math.min(MAX_DAMAGE, this.bruises[i] + (down ? 2 : 1));
    this.views[i].ch.setDamage(this.bruises[i]);
  }

  /** The same sounds and snow as in a race, without the words. */
  private itemEvent(e: ItemEvent): void {
    const { actors } = this.play;
    const hit = actors[e.target ?? e.by].sim;
    if (e.type === 'splat') this.powder!.throw(hit, 50, 0, 0.8, 1.2);
    if (this.quiet) return;
    const { audio } = this.sound;
    const at = { at: actors[e.by].sim.pos };
    if (e.type === 'wax') audio.event('rocketWax', at);
    else if (e.type === 'puff') audio.event('airbag', at);
    else if (e.type === 'throw') audio.event('snowball', at);
    else if (e.type === 'splat') audio.event('snowballHit', { at: hit.pos });
    else if (e.type === 'pop') audio.event('airbagHit', { at: hit.pos });
    else if (e.type === 'hook') audio.event('grabRider', { at: hit.pos });
  }

  private bout(d: Play['duels'][number]): Bout {
    const at = (a: Actor): RiderView => this.views[this.play.actors.indexOf(a)];
    return { f: d.f, views: [at(d.a), at(d.b)], riders: [d.a.sim, d.b.sim], names: [d.def.a, d.def.b], me: null };
  }

  private runCues(first: boolean): void {
    const now = first ? 0 : this.time;
    for (; this.cue < this.cues.length && this.cues[this.cue].at <= now + 1e-6; this.cue++) {
      const c = this.cues[this.cue];
      const a = this.play.actor(c.who);
      const { ch } = this.views[this.play.actors.indexOf(a)];
      if (c.pose !== undefined) ch.hold(c.pose, first);
      if (c.move && !first) ch.play(c.move, 1, c.cut);
      if (c.face !== undefined) ch.express(c.face);
      if (c.head) {
        this.heads[this.play.actors.indexOf(a)] = c.head;
        if (c.cut) ch.rig.glance.splice(0, 2, ...c.head);
      }
      if (c.eyes) ch.lookAt(...c.eyes);
      if (c.line && !first && !this.quiet) this.lines.say(c.line, a.sim.pos);
    }
  }

  private pose(): void {
    const { play, fights } = this;
    play.actors.forEach((a, i) => {
      const v = this.views[i];
      const d = play.duelOf(a);
      // The fight code lets go of a rider once, on the first frame after the fight.
      if (d || this.posed.has(a)) fights.pose(v, a.sim, d?.f ?? null, d?.b === a ? 1 : 0, FRAME);
      if (d) this.posed.add(a);
      if (!this.posed.has(a)) v.turn = ((a.def.turn ?? 0) * Math.PI) / 180;
      const { glance } = v.ch.rig;
      for (const k of [0, 1] as const) glance[k] += (this.heads[i][k] - glance[k]) * (1 - Math.exp(-14 * FRAME));
      v.ch.talk(this.mouth(a));
      v.update(a.sim, d ? NO_INPUT : a.input, FRAME);
      fights.after(v, a.sim);
      this.items.wear(v, a.sim, play.holding(a), FRAME);
    });
    this.items.draw(play.items, this.views, FRAME);
  }

  private mouth(a: Actor): number {
    const t = this.time;
    let c: Cue | null = null;
    for (const q of this.cues) if (q.who === a.def.who && speaks(q) && q.at <= t) c = q;
    if (!c) return 0;
    return c.line ? this.lines.mouth(c.line, t - c.at) : mumble(t - c.at, c.mouth!);
  }

  private clear(): void {
    for (const v of this.views) {
      this.items.strip(v);
      v.dispose();
    }
    this.views = [];
    this.powder?.dispose();
    this.powder = null;
  }

  dispose(): void {
    this.clear();
  }
}
