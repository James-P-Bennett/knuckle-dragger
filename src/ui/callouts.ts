// The loud words: one at a time, by rank. A callout slams in, holds, and is torn in half.

import { box, drawing, make } from './dom';
import { faceOf } from './faces';
import { ITEMS } from './items';
import { paper } from './paper';
import { calm } from './settings';

/** 1 a small remark, 2 money won or lost, 3 a big moment, 4 the countdown and the finish. */
export type Rank = 1 | 2 | 3 | 4;

export interface Callout {
  word: string;
  lead?: string; // a short line above the word
  rank: Rank;
  bad?: boolean; // red, for bad news only
  low?: boolean; // down by the rider, where the eyes are, and not up in the sky
  face?: string; // a rider's id, for who it is about
  art?: string; // an item's picture
  seconds: number;
}

const PATIENCE = 1; // seconds a lesser callout waits for its turn before it is old news

/** Decides which callout is up. No page elements in here, so it can be tested. */
export class CalloutQueue {
  now: Callout | null = null;
  left = 0;
  private next: Callout | null = null;
  private waited = 0;

  /** Returns true when the callout went straight up. */
  push(c: Callout): boolean {
    if (!this.now || c.rank >= this.now.rank) {
      this.now = c;
      this.left = c.seconds;
      return true;
    }
    if (!this.next || c.rank >= this.next.rank) {
      this.next = c;
      this.waited = 0;
    }
    return false;
  }

  /** Returns true when what is on screen changed. */
  step(dt: number): boolean {
    if (this.next && (this.waited += dt) > PATIENCE) this.next = null;
    if (!this.now || (this.left -= dt) > 0) return false;
    this.now = this.next;
    this.next = null;
    this.left = this.now?.seconds ?? 0;
    return true;
  }

  clear(): void {
    this.now = this.next = null;
  }
}

const WIDTH = [0, 300, 420, 620, 0];
const HEIGHT = [0, 62, 118, 152, 0];

export class Callouts {
  readonly el = make('div', 'kd-calls');
  private queue = new CalloutQueue();
  private live: HTMLElement | null = null;
  private seed = 1;
  private side = false;

  push(c: Callout): void {
    if (this.queue.push(c)) this.show();
  }

  step(dt: number): void {
    if (this.queue.step(dt)) this.show();
  }

  clear(): void {
    this.queue.clear();
    this.live = null;
    this.el.replaceChildren();
  }

  /** In a fight the callouts go to the right edge, and the one that is up moves with them both ways. */
  aside(on: boolean): void {
    this.side = on;
    this.live?.classList.toggle('side', on);
  }

  /** True while a callout sits in the trick name's place. */
  get low(): boolean {
    return this.queue.now?.low === true && !this.side;
  }

  private show(): void {
    const old = this.live;
    const c = this.queue.now;
    this.live = null;
    if (c) {
      old?.remove();
      this.live = this.build(c);
      this.el.append(this.live);
    } else if (old) {
      if (calm()) return old.remove();
      old.classList.add('torn');
      old.addEventListener('animationend', () => old.remove(), { once: true });
    }
  }

  /** Two halves that meet on a ragged line, so the whole thing can be ripped apart later. */
  private build(c: Callout): HTMLElement {
    const seed = this.seed++;
    const half = (side: string): HTMLElement => {
      const e = box(`half ${side}`);
      if (c.rank < 4) e.append(paper(WIDTH[c.rank], HEIGHT[c.rank], seed));
      const words = c.face || c.art ? box('words') : e;
      if (c.lead) words.append(make('small', '', c.lead));
      words.append(make('b', '', c.word));
      if (words === e) return e;
      e.classList.add('pictured');
      if (c.face) {
        const photo = make('div', 'photo');
        photo.style.backgroundImage = `url("${faceOf(c.face)}")`;
        e.append(photo);
      } else e.append(drawing('0 0 100 100', ITEMS[c.art!] ?? '', 'art'));
      e.append(words);
      return e;
    };
    const right = half('right');
    right.setAttribute('aria-hidden', 'true');
    return box(`kd-call rank${c.rank}${c.bad ? ' bad' : ''}${c.low ? ' low' : ''}${this.side ? ' side' : ''}`, half('left'), right);
  }
}
