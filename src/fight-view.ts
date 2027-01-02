// Shows a fight: poses and face damage for both riders, the prompts on screen and the sounds.

import type { GameAudio } from './audio';
import { MAX_DAMAGE, type MoveName } from './art/character';
import type { RiderView } from './rider-view';
import { Dir, FIGHT, Fight, falling, locked, untilSnow } from './sim/fight';
import type { Rider } from './sim/rider';

const PUNCH: Record<Dir, MoveName> = { up: 'punchUp', down: 'punchDown', left: 'punchLeft', right: 'punchRight' };
const KEY: Record<Dir, string> = { up: 'W', left: 'A', down: 'S', right: 'D' };
const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };
const SQUARE = 0.95; // radians each rider turns toward the other, the upper body does the rest

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const get = (id: string): HTMLElement => document.getElementById(id)!;

type Side = 0 | 1;
/** One fight as the page sees it: who is drawn where, and which side the player is on, if any. */
export interface Bout {
  f: Fight;
  views: readonly [RiderView, RiderView];
  riders: readonly [Rider, Rider];
  names: readonly [string, string]; // first names, for the words on screen
  me: Side | null;
}

export class FightView {
  private damage = new WeakMap<RiderView, number>();
  private down = new Set<RiderView>(); // knocked down since the last frame
  private aiming = new WeakSet<RiderView>();
  private word = get('fight-word');
  private arrow = get('fight-arrow');
  private arrowKey = get('fight-key');
  private ring = get('fight-ring');
  private box = get('fight');
  private pips = [get('fight-me'), get('fight-them')];
  private flash = 0;
  private note = '';

  constructor(private audio: GameAudio) {}

  heal(views: readonly RiderView[]): void {
    for (const v of views) {
      this.damage.delete(v);
      this.down.delete(v);
      v.ch.setDamage(0);
    }
  }

  /** Once per simulation step, for every fight that had one. */
  step(b: Bout, say: (text: string) => void): void {
    const { f, views, me } = b;
    const att = f.attacker;
    const def = att === 0 ? 1 : 0;
    // The player's own fight sounds close. Everyone else's comes from where they are.
    const sound = (name: 'grabRider' | 'windup' | 'punch' | 'knockout' | 'block' | 'bail', power?: number): void =>
      this.audio.event(name, { power, at: me === null ? b.riders[att].pos : undefined });
    const them = me === null ? '' : b.names[me === 0 ? 1 : 0];
    for (const e of f.events) {
      if (e === 'grab') sound('grabRider');
      else if (e === 'windup') {
        // Stretch the swing so the blow lands exactly when the wind up ends.
        const move = PUNCH[f.dir];
        views[att].ch.play(move, views[att].ch.anim.hitTime(move) / f.windup);
        sound('windup');
      } else if (e === 'hit' || e === 'knockdown') {
        // The last blow sends both, and is one punch.
        const last = f.events.includes('knockdown');
        if (e === 'hit') {
          const hurt = Math.min(MAX_DAMAGE, (this.damage.get(views[def]) ?? 0) + (last ? 2 : 1));
          this.damage.set(views[def], hurt);
          views[def].ch.setDamage(hurt);
          sound('punch', last ? 1 : 0.7);
          if (me !== null) {
            this.flash = 0.25;
            this.note = att === me ? 'SMACK!' : 'OUCH!';
          }
          if (!last) views[def].ch.play('stagger', 1.3);
        } else {
          sound('knockout');
          this.down.add(views[def]);
          if (me !== null) say(att === me ? `${them} is down!` : 'Knocked down!');
        }
      } else if (e === 'block') {
        // The turn has already changed hands, so the blocker is the attacker now.
        views[att].ch.stop();
        sound('block');
        if (me !== null) this.note = att === me ? 'BLOCKED! YOUR TURN' : `${them.toUpperCase()} BLOCKED IT`;
      } else if (e === 'shakeOff' || e === 'bail') {
        sound('bail');
        if (me === null) continue;
        if (e === 'bail') say(f.loser === me ? 'Bailed out' : `${them} bailed`);
        else say(f.loser === me ? `Shook ${them} off` : `${them} got away`);
      } else if (e === 'pileUp' && me !== null) say('Pile up!');
      else if (e === 'split' && me !== null) say('Lost your grip');
    }
    if (f.events.includes('bump')) views[1].ch.play('stagger', 2);
  }

  /** Every frame for every rider, before their view is updated. Without a fight it lets go. */
  pose(v: RiderView, r: Rider, f: Fight | null, side: Side, dt: number): void {
    const on = f !== null && locked(f);
    // Turning right lowers the yaw. The second rider is on side f.side of the first.
    const way = f === null ? 0 : side === 0 ? -f.side : f.side;
    const goal = on ? wrap(Math.atan2(r.vel.x, r.vel.z) + way * SQUARE - r.yaw) : 0;
    v.turn += wrap(goal - v.turn) * (1 - Math.exp(-12 * dt));
    if (Math.abs(v.turn) < 0.002) v.turn = 0;
    if (on) {
      const defending = f.attacker !== side;
      const guarding = (f.phase === 'windup' && defending && f.guess !== null) || (f.phase === 'block' && !defending);
      v.ch.aim(way * (Math.PI / 2 - SQUARE));
      v.ch.hold(guarding ? 'block' : f.off > 0.12 ? 'grappleAir' : 'grapple');
      this.aiming.add(v);
    } else if (this.aiming.delete(v)) {
      v.ch.aim(null);
      v.ch.hold(null);
    }
  }

  /** After the rider's view is updated: the game's own crash move gives way to a knockdown. */
  after(v: RiderView, r: Rider): void {
    if (this.down.delete(v)) v.ch.play('knockdown');
    if (v.ch.anim.move === 'knockdown' && r.crashed < 0.42) v.ch.play('getUp', 1.9);
  }

  /** The prompts for the player's own fight, or nothing. */
  draw(b: Bout | null, dt: number): void {
    this.flash = Math.max(0, this.flash - dt);
    if (!b || b.me === null || !locked(b.f)) {
      this.box.style.display = 'none';
      return;
    }
    this.box.style.display = 'block';
    const { f, me } = b;
    // The snow is coming up and they are still holding on. That puts both of them down.
    const close = falling(f) && untilSnow(b.riders[me]) < 0.9;
    const them = b.names[me === 0 ? 1 : 0].toUpperCase();
    const mine = f.attacker === me;
    const swing = f.phase === 'windup';
    this.box.className = `${mine ? 'mine' : 'theirs'} ${swing ? 'swing' : ''} ${this.flash > 0 ? 'flash' : ''}`;
    this.pips.forEach((p, i) => {
      const left = FIGHT.toWin - f.hits[i === me ? 1 : 0];
      p.textContent = `${i === 0 ? 'YOU' : them} ${'●'.repeat(left)}${'○'.repeat(FIGHT.toWin - left)}`;
    });
    this.word.textContent =
      close ? 'SHIFT TO LET GO!'
      : f.phase === 'grab' ? (mine ? `GOT ${them}` : f.loose > FIGHT.grabTime ? 'SAW THAT COMING! SHIFT TO SHAKE LOOSE' : 'GRABBED! SHIFT TO SHAKE LOOSE')
      : f.phase === 'ready' ? (mine ? 'SWING: W A S D' : 'GET READY')
      : swing ? (mine ? '' : f.guess === null ? 'BLOCK!' : f.guess === f.dir ? 'GOOD' : 'WRONG WAY')
      : this.note;
    this.arrow.style.display = swing ? 'flex' : 'none';
    if (swing) {
      this.arrowKey.textContent = KEY[f.dir];
      (this.arrow.firstElementChild as HTMLElement).style.transform = `rotate(${TURN[f.dir]}deg)`;
      this.ring.style.transform = `scale(${1 + 0.9 * (1 - f.t / f.windup)})`;
    }
  }
}
