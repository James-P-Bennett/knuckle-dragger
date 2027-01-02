// Teaches one key at a time, at the moment it is first needed. Once the player has used a key it
// never comes back. The full list is on the pause sheet.

import { box, make, onChange } from './dom';
import { keyCap, paper } from './paper';

/** What the coach looks at. */
export interface Scene {
  grounded: boolean;
  air: number; // seconds in this air
  tiny: boolean; // rolled off a bump, where spins and flips do nothing
  rail: boolean;
  lit: boolean; // super moves are on
  holding: boolean; // a grab is being held
  speed: number; // m/s
  down: boolean; // lying in the snow
  riding: number; // seconds since the gate opened
  item: boolean;
  fight: boolean; // locked with another rider, where no riding key does anything
}

export interface Lesson {
  id: string;
  keys: string[]; // as printed on the keys
  codes: string[]; // any of these counts as using it
  text: string;
  then?: [key: string, text: string]; // a second key on the same strip
  uses: number; // presses in the right moment before it counts as learned, 0 when showing it is enough
  when: (s: Scene) => boolean;
}

const START = 0.9; // seconds after the gate opens, when the big Go is off the snow
const flying = (s: Scene): boolean => !s.grounded && !s.rail && !s.tiny && s.air > 0.12;
const rolling = (s: Scene): boolean => s.grounded && !s.down && s.riding > START;

// The one shown least often wins, and this order settles a tie. So a player who ignores a lesson
// still gets to see the next one.
export const LESSONS: Lesson[] = [
  { id: 'fight', keys: ['W', 'A', 'S', 'D'], codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], text: 'Swing or block', then: ['Shift', 'Bail out'], uses: 8, when: (s) => s.fight },
  { id: 'balance', keys: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], text: 'Keep your balance', uses: 2, when: (s) => s.rail },
  { id: 'super', keys: ['I'], codes: ['KeyI'], text: 'Super move, in the air', uses: 1, when: (s) => s.lit && !s.rail && !s.down },
  { id: 'letgo', keys: [], codes: [], text: 'Let go before you land', uses: 0, when: (s) => flying(s) && s.holding },
  { id: 'flip', keys: ['W', 'S'], codes: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'], text: 'Flip', uses: 1, when: flying },
  { id: 'grab', keys: ['J', 'K', 'L'], codes: ['KeyJ', 'KeyK', 'KeyL'], text: 'Hold one to grab', uses: 2, when: flying },
  { id: 'spin', keys: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], text: 'Spin', uses: 1, when: flying },
  { id: 'steer', keys: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], text: 'Steer', uses: 2, when: rolling },
  { id: 'jump', keys: ['Space'], codes: ['Space'], text: 'Hold, then let go to jump', uses: 1, when: (s) => rolling(s) && s.riding > 3 },
  { id: 'item', keys: ['E'], codes: ['KeyE'], text: 'Use what you are holding', uses: 1, when: (s) => s.item && rolling(s) },
  { id: 'tuck', keys: ['W'], codes: ['KeyW', 'ArrowUp'], text: 'Tuck for speed', uses: 1, when: (s) => rolling(s) && s.riding > 9 },
  { id: 'back', keys: ['R'], codes: ['KeyR'], text: 'Back to the last checkpoint', uses: 1, when: (s) => rolling(s) && s.riding > 9 && s.speed < 1.5 },
];

/** In a fight only the fight keys work, so nothing else is taught or learned there. */
const fits = (l: Lesson, s: Scene): boolean => s.fight === (l.id === 'fight') && l.when(s);

const SHOW = 5; // seconds before a lesson gives up for now
const LEAST = 1.1; // seconds it stays once it is up, or nobody could read it
const REST = 1.6; // seconds of peace between two lessons
const TRIES = 3; // after this many showings the player clearly does not care

/** Picks the lesson. No page elements in here, so it can be tested. */
export class Coach {
  now: Lesson | null = null;
  private t = 0;
  private rest = 0;
  private uses = new Map<string, number>();
  private tries = new Map<string, number>();
  private known: Set<string>;
  private scene: Scene | null = null;

  constructor(known: string[] = [], private onLearn: (all: string[]) => void = () => {}) {
    this.known = new Set(known);
  }

  /** A key went down. It counts for every lesson it fits right now, shown or not. */
  press(code: string): void {
    if (!this.scene) return;
    for (const l of LESSONS) {
      if (this.known.has(l.id) || !l.codes.includes(code) || !fits(l, this.scene)) continue;
      const n = (this.uses.get(l.id) ?? 0) + 1;
      this.uses.set(l.id, n);
      if (n >= l.uses) this.learn(l);
    }
  }

  private learn(l: Lesson): void {
    this.known.add(l.id);
    this.onLearn([...this.known]);
  }

  step(s: Scene, dt: number): void {
    this.scene = s;
    this.t += dt;
    // A fight does not wait for its turn, and its keys stay up until it is over.
    if (s.fight) {
      const l = LESSONS.find((q) => q.id === 'fight')!;
      if (this.now === l || this.known.has(l.id)) {
        if (this.now !== l || (this.known.has(l.id) && this.t > LEAST)) this.now = null;
        return;
      }
      this.now = l;
      this.t = 0;
      return;
    }
    if (this.now?.id === 'fight') {
      this.now = null;
      this.rest = REST;
    }
    if (this.now) {
      const l = this.now;
      const done = this.known.has(l.id);
      if (this.t < (done ? 0.5 : LEAST)) return;
      if (!done && fits(l, s) && this.t < SHOW) return;
      if (l.uses === 0) this.learn(l);
      this.now = null;
      this.rest = REST;
      return;
    }
    if ((this.rest -= dt) > 0) return;
    const tries = (q: Lesson): number => this.tries.get(q.id) ?? 0;
    const l = LESSONS.filter((q) => !this.known.has(q.id) && tries(q) < TRIES && fits(q, s)).sort((a, b) => tries(a) - tries(b))[0];
    if (!l) return;
    this.tries.set(l.id, tries(l) + 1);
    this.now = l;
    this.t = 0;
  }

  /** Between runs: take the lesson down but remember what was learned. */
  clear(): void {
    this.now = null;
    this.scene = null;
    this.rest = 0;
  }

  forget(): void {
    this.known.clear();
    this.uses.clear();
    this.tries.clear();
    this.clear();
    this.onLearn([]);
  }
}

/** The strip that shows the coach's pick: near the rider when there is room, at the top if not. */
export class HelpStrip {
  readonly el = box('kd-help', paper(300, 46, 77));
  private line = make('span');
  private put: (id: string | null) => void;
  private sink: (low: boolean) => void;

  constructor(readonly coach: Coach) {
    this.el.append(this.line);
    this.put = onChange<string | null>((id) => {
      this.el.classList.toggle('on', id !== null);
      const l = LESSONS.find((q) => q.id === id);
      if (l) this.line.replaceChildren(...l.keys.map(keyCap), l.text, ...(l.then ? [box('kd-key then', l.then[0]), l.then[1]] : []));
    });
    this.put(null);
    this.sink = onChange<boolean>((low) => void this.el.classList.toggle('low', low));
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.coach.press(e.code);
    });
  }

  draw(room: boolean): void {
    this.sink(room);
    this.put(this.coach.now?.id ?? null);
  }
}
