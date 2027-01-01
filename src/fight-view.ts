// Shows a fight: poses and face damage for both riders, the prompts on screen and the sounds.

import type { GameAudio } from './audio';
import { MAX_DAMAGE, type MoveName } from './art/character';
import type { RiderView } from './rider-view';
import { Dir, FIGHT, Fight, locked } from './sim/fight';
import type { Rider } from './sim/rider';

const PUNCH: Record<Dir, MoveName> = { up: 'punchUp', down: 'punchDown', left: 'punchLeft', right: 'punchRight' };
const KEY: Record<Dir, string> = { up: 'W', left: 'A', down: 'S', right: 'D' };
const TURN: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };
const SQUARE = 0.95; // radians each rider turns toward the other, the upper body does the rest

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const get = (id: string): HTMLElement => document.getElementById(id)!;

export class FightView {
  private damage: [number, number] = [0, 0];
  private word = get('fight-word');
  private arrow = get('fight-arrow');
  private arrowKey = get('fight-key');
  private ring = get('fight-ring');
  private box = get('fight');
  private pips = [get('fight-me'), get('fight-them')];
  private flash = 0;
  private note = '';
  private aiming = false;

  rival = 'RIVAL'; // first name of the opponent, for the words on screen

  constructor(private audio: GameAudio) {}

  heal(views: RiderView[]): void {
    this.damage = [0, 0];
    for (const v of views) v.ch.setDamage(0);
  }

  /** Once per simulation step. */
  step(f: Fight, views: [RiderView, RiderView], say: (text: string) => void): void {
    const them = views[1];
    const att = f.attacker;
    for (const e of f.events) {
      if (e === 'grab') {
        this.audio.event('grabRider');
      } else if (e === 'windup') {
        // Stretch the swing so the blow lands exactly when the wind up ends.
        const move = PUNCH[f.dir];
        views[att].ch.play(move, views[att].ch.anim.hitTime(move) / f.windup);
        this.audio.event('windup');
      } else if (e === 'hit' || e === 'knockdown') {
        const hurt = att === 0 ? 1 : 0;
        this.damage[hurt] = Math.min(MAX_DAMAGE, this.damage[hurt] + 1);
        views[hurt].ch.setDamage(this.damage[hurt]);
        this.audio.event('punch', { power: e === 'hit' ? 0.7 : 1 });
        this.flash = 0.25;
        if (e === 'hit') {
          this.note = att === 0 ? 'SMACK!' : 'OUCH!';
          views[hurt].ch.play('stagger', 1.3);
        }
        else {
          this.audio.event('knockout');
          say(att === 0 ? `${this.rival} is down!` : 'Knocked down!');
        }
      } else if (e === 'block') {
        // The turn has already changed hands, so the blocker is the attacker now.
        views[att].ch.stop();
        this.audio.event('block');
        this.note = att === 0 ? 'BLOCKED! YOUR TURN' : `${this.rival.toUpperCase()} BLOCKED IT`;
      } else if (e === 'shakeOff') {
        this.audio.event('bail');
        say(f.loser === 0 ? `Shook ${this.rival} off` : `${this.rival} got away`);
      } else if (e === 'bail') {
        this.audio.event('bail');
        say(f.loser === 0 ? 'Bailed out' : `${this.rival} bailed`);
      } else if (e === 'pileUp') say('Pile up!');
      else if (e === 'split') say('Lost your grip');
    }
    if (f.events.includes('bump')) them.ch.play('stagger', 2);
  }

  /** Before the rider views are updated. */
  pose(f: Fight, views: [RiderView, RiderView], riders: [Rider, Rider], dt: number): void {
    const on = locked(f);
    const ease = 1 - Math.exp(-12 * dt);
    const travel = Math.atan2(riders[0].vel.x, riders[0].vel.z);
    views.forEach((v, i) => {
      // Turning right lowers the yaw. The second rider is on side f.side of the first.
      const way = i === 0 ? -f.side : f.side;
      const goal = on ? wrap(travel + way * SQUARE - riders[i].yaw) : 0;
      v.turn += wrap(goal - v.turn) * ease;
      if (Math.abs(v.turn) < 0.002) v.turn = 0;
      if (on) v.ch.aim(way * (Math.PI / 2 - SQUARE));
      else if (this.aiming) v.ch.aim(null);
      const defending = f.attacker !== i;
      const guarding = on && ((f.phase === 'windup' && defending && f.guess !== null) || (f.phase === 'block' && !defending));
      if (on) v.ch.hold(guarding ? 'block' : 'grapple');
      else if (this.aiming) v.ch.hold(null);
    });
    this.aiming = on;
  }

  /** After the rider views are updated: the game's own crash move gives way to a knockdown. */
  after(f: Fight, views: [RiderView, RiderView], riders: [Rider, Rider], downed: boolean): void {
    if (downed) views[f.loser].ch.play('knockdown');
    views.forEach((v, i) => {
      if (v.ch.anim.move === 'knockdown' && riders[i].crashed < 0.42) v.ch.play('getUp', 1.9);
    });
  }

  draw(f: Fight, dt: number): void {
    this.flash = Math.max(0, this.flash - dt);
    const on = locked(f);
    this.box.style.display = on ? 'block' : 'none';
    if (!on) return;
    const mine = f.attacker === 0;
    const swing = f.phase === 'windup';
    this.box.className = `${mine ? 'mine' : 'theirs'} ${swing ? 'swing' : ''} ${this.flash > 0 ? 'flash' : ''}`;
    this.pips.forEach((p, i) => {
      const left = FIGHT.toWin - f.hits[i === 0 ? 1 : 0];
      p.textContent = `${i === 0 ? 'YOU' : this.rival.toUpperCase()} ${'●'.repeat(left)}${'○'.repeat(FIGHT.toWin - left)}`;
    });
    this.word.textContent =
      f.phase === 'grab' ? (mine ? `GOT ${this.rival.toUpperCase()}` : 'GRABBED! SHIFT TO SHAKE LOOSE')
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
