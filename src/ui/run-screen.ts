// The run screen. It knows nothing about the race or the rider: it is told what to show, and it
// touches the page only when something changed. The middle of the screen stays empty.

import './ui.css';
import type { CastMember } from '../art/cast';
import { ArmMeter } from './arm';
import { Callouts } from './callouts';
import { box, drawing, make, onChange, shown, textOf } from './dom';
import { faceOf } from './faces';
import { watchFilm } from './film';
import { Coach, HelpStrip } from './help';
import { ITEMS, ROLL, rollAt } from './items';
import { FONT_LICENSES } from './licenses';
import { keyCap, paper } from './paper';
import { PauseSheet } from './pause';
import { calm, learned, save } from './settings';

const FACE = 5.1; // rem from one face to the next
const FACE_ME = 7.1; // the player's own face is bigger

/** The rope in front of the fuse's spark, one gentle wave drawn once. */
const WAVE = (x: number): number => 9 + Math.sin(x / 24) * 3;
function rope(): SVGSVGElement {
  let d = `M2 ${WAVE(2).toFixed(1)}`;
  for (let x = 8; x <= 298; x += 6) d += `L${x} ${WAVE(x).toFixed(1)}`;
  return drawing('0 0 300 18', `<path d="${d}" class="ink" stroke-width="10"/><path d="${d}" stroke="#fff4dc" stroke-width="5"/><path d="${d}" stroke="#15151d" stroke-width="5" stroke-dasharray="2 6"/>`, 'rope');
}

const TOOTH = '<path d="M4 4C8 1 10 4 12 4C14 4 16 1 20 4C24 9 20 13 19 17C18 21 18 25 16 25C14 25 14 17 12 17C10 17 10 25 8 25C6 25 6 21 5 17C4 13 0 9 4 4Z" fill="#fff" class="ink" stroke-width="2.6"/>';
const POW = '<path d="M20 1L24 11L34 5L30 15L39 19L30 24L35 34L25 30L20 39L16 30L6 35L10 24L1 20L10 15L5 6L16 11Z" fill="#fff" class="ink" stroke-width="3.4"/>';

/** Biggest size in rem at which a trick name still fits its strip. */
let ruler: CanvasRenderingContext2D | null = null;
function fit(text: string, room: number, most: number): number {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = '100px Knewave';
  return Math.min(most, (room * 100) / Math.max(1, ruler.measureText(text).width));
}

export class RunScreen {
  readonly el = make('div', 'kd-run');
  readonly callouts = new Callouts();
  readonly coach = new Coach(learned(), (all) => save({ learned: all }));
  readonly pause = new PauseSheet(() => this.coach.forget());
  private help = new HelpStrip(this.coach);
  private arm = new ArmMeter();
  private strip = make('div', 'kd-order');
  private faces = new Map<string, { el: HTMLElement; move: (y: number) => void; me: (on: boolean) => void; lost: (teeth: number) => void; brawl: (on: boolean) => void }>();
  private placeEl = make('div', 'kd-place');

  /** Time in a race, points in a trick event. */
  readonly corner: (text: string) => void;
  readonly speed: (kmh: string) => void;
  readonly gap: (text: string) => void;
  /** The points and the multiplier of the running chain, both empty when there is none. */
  readonly pot: (text: string) => void;
  readonly times: (text: string) => void;
  readonly trick: (name: string) => void;
  readonly note: (text: string) => void;
  /** What the rider is holding, or nothing. A new item flips through the pictures first. */
  readonly item: (name: string) => void;
  /** Share of the chain clock that is left, or null when no chain runs. */
  readonly fuse: (left: number | null) => void;
  /** Lean on a rail from -1 to 1, or null off the rails. */
  readonly balance: (lean: number | null) => void;
  private held = '';
  private roll = 0;
  private picture: (name: string) => void;
  private landed: (on: boolean) => void;
  private showPlace: (place: number) => void;
  private showOf: (text: string) => void;
  private lastPlace = 0;
  /** True when points decide the event, and the corner shows them instead of the time. */
  scoring = true;
  /** True when the strip above the arm is free, so help can be shown there. */
  room = false;
  /** Before the gate opens the arm stays out of the way of the countdown. */
  readonly waiting = onChange<boolean>((on) => void this.el.classList.toggle('waiting', on));
  /** The player is locked in a fight. The callouts move aside, so the prompts are never covered. */
  fighting = false;
  private aside = onChange<boolean>((on) => this.callouts.aside(on));
  private verdict = onChange<boolean>((on) => void this.el.classList.toggle('verdict', on));

  constructor() {
    const corner = make('div', 'kd-corner kd-num');
    const speed = make('span');
    const speedBox = box('kd-speed kd-num', speed, tag('km/h', 44));
    const of = make('span');
    const ofTag = box('kd-tag kd-of', paper(52, 34, 5), of);
    const gap = make('span');
    const gapTag = box('kd-tag kd-gap', paper(180, 36, 9), gap);
    const itemName = make('span');
    const item = box('kd-item', paper(132, 168, 21), make('i', 'hole'), box('art'), itemName, keyCap('E'));
    const itemArt = item.querySelector<HTMLElement>('.art')!;
    const name = make('div', 'kd-trick');
    const note = make('span');
    const noteTag = box('kd-tag kd-note', paper(140, 32, 14), note);
    const pot = make('span');
    const times = make('b');
    const points = box('kd-pot kd-num', pot, times, noteTag);
    const burn = rope();
    const cut = box('cut', burn);
    const spark = drawing('-16 -16 32 32', '<path d="M0 -15L4 -5L14 -8L7 1L13 10L2 6L-3 15L-5 5L-15 5L-7 -2L-12 -11L-3 -6Z" fill="#ff6a1a" class="ink" stroke-width="3"/><circle r="4" fill="#fff4dc"/>', 'spark');
    const fuse = box('kd-fuse', cut, spark);
    const needle = make('i');
    const level = box('kd-balance', paper(270, 30, 40), drawing('0 0 260 20', '<path d="M4 18L12 2M12 18L20 2M20 18L28 2M28 18L36 2M224 18L232 2M232 18L240 2M240 18L248 2M248 18L256 2" stroke="#d8232f" stroke-width="4"/><path d="M130 0V20M95 7V13M165 7V13" class="ink" stroke-width="3"/>', 'marks'), needle);

    const low = box('kd-low', level, name, points, fuse);
    this.el.append(this.strip, box('kd-rank', this.placeEl, ofTag), gapTag, corner, speedBox, item, low, this.arm.el, this.help.el, this.callouts.el);

    this.corner = textOf(corner);
    this.speed = onChange<string>((v) => {
      speed.textContent = v;
      speedBox.hidden = v === '';
    });
    const gapText = textOf(gap);
    const gapOn = shown(gapTag);
    this.gap = (v) => (gapText(v), gapOn(v !== ''));
    const noteText = textOf(note);
    const noteOn = shown(noteTag);
    this.note = (v) => (noteText(v), noteOn(v !== ''));
    this.pot = textOf(pot);
    this.times = textOf(times);
    this.trick = onChange<string>((v) => {
      name.textContent = v;
      if (v) name.style.fontSize = `${fit(v, 70, 5.6).toFixed(2)}rem`;
    });
    this.item = onChange<string>((v) => {
      this.held = v;
      this.roll = calm() || !ITEMS[v] ? ROLL : 0;
      item.hidden = v === '';
      if (v) this.turnCard(0);
    });
    this.picture = onChange<string>((v) => itemArt.replaceChildren(...(ITEMS[v] ? [drawing('0 0 100 100', ITEMS[v])] : [])));
    this.landed = onChange<boolean>((on) => {
      item.classList.toggle('ready', on);
      itemName.textContent = on ? this.held : '';
      if (on && !calm()) item.animate([{ transform: 'scale(1.18) rotate(4deg)' }, { transform: 'none' }], { duration: 160, easing: 'cubic-bezier(.3, 1.5, .6, 1)' });
    });
    const fuseOn = shown(fuse);
    const burnTo = onChange<number>((px) => {
      // The rope is uncovered, not stretched, so its twist keeps its size.
      cut.style.transform = `translateX(${(px - 300) / 10}rem)`;
      burn.style.transform = `translateX(${(300 - px) / 10}rem)`;
      spark.style.transform = `translate(${px / 10}rem, ${(WAVE(px) - 9) / 10}rem)`;
    });
    this.fuse = (left) => {
      fuseOn(left !== null);
      if (left !== null) burnTo(Math.round(Math.max(0, Math.min(1, left)) * 300));
    };
    const levelOn = shown(level);
    const tip = onChange<number>((x) => void (needle.style.transform = `translateX(${x / 10}rem)`));
    this.balance = (lean) => {
      levelOn(lean !== null);
      if (lean !== null) tip(Math.round(Math.max(-1, Math.min(1, lean)) * 122));
    };
    const ofText = textOf(of);
    const ofOn = shown(ofTag);
    this.showOf = (v) => (ofText(v), ofOn(v !== ''));
    this.showPlace = onChange<number>((n) => {
      this.placeEl.textContent = n ? ordinal(n).toUpperCase() : '';
      if (n && this.lastPlace && !calm()) {
        // Hit hard on the way up, sag on the way down.
        const won = n < this.lastPlace;
        this.placeEl.animate(won ? [{ transform: 'scale(1.35)' }, { transform: 'none' }] : [{ transform: 'translateY(.8rem) rotate(3deg)', color: '#e2232e' }, { transform: 'none' }], { duration: won ? 220 : 380, easing: 'cubic-bezier(.2,1.4,.4,1)' });
      }
      this.lastPlace = n;
    });
    this.reset();
  }

  /** Nothing running: an empty screen before the gate opens. */
  reset(): void {
    this.lastPlace = 0;
    this.place(0, 0);
    this.order([], '');
    for (const t of [this.gap, this.pot, this.times, this.trick, this.note, this.item, this.corner, this.speed]) t('');
    this.fuse(null);
    this.balance(null);
    this.meter(0, false);
    this.callouts.clear();
    this.coach.clear();
    this.room = this.fighting = false;
    this.waiting(false);
    this.step(0);
  }

  private turnCard(dt: number): void {
    this.roll += dt;
    this.landed(false);
    this.picture(rollAt(this.roll, this.held));
    if (this.roll >= ROLL) this.landed(true);
  }

  /** True when an item is in hand and its card has stopped flipping. */
  get itemReady(): boolean {
    return this.held !== '' && this.roll >= ROLL;
  }

  /** Somebody took a hit: their face in the running order winces. */
  wince(id: string): void {
    if (!calm()) this.faces.get(id)?.el.animate({ rotate: ['0deg', '-22deg', '16deg', '-9deg', '0deg'], scale: ['1', '.82', '1.08', '1', '1'] }, { duration: 420 });
  }

  /** What a rival has been through: teeth gone so far, and whether they are in a fight right now. */
  state(id: string, teethLost: number, brawling: boolean): void {
    const f = this.faces.get(id);
    f?.lost(teethLost);
    f?.brawl(brawling);
  }

  /** 0 hides the place. */
  place(n: number, of: number): void {
    this.showPlace(n);
    this.showOf(n ? `of ${of}` : '');
  }

  /** The running order, best first, by rider id. */
  order(ids: readonly string[], me: string): void {
    for (const [id, f] of this.faces) {
      if (ids.includes(id)) continue;
      f.el.remove();
      this.faces.delete(id);
    }
    let y = 0;
    for (const id of ids) {
      let f = this.faces.get(id);
      if (!f) {
        const el = make('div', 'face');
        const src = faceOf(id);
        if (src) el.style.backgroundImage = `url("${src}")`;
        this.strip.append(el);
        const count = make('span');
        const gone = box('kd-tag lost', paper(56, 30, 3 + this.faces.size), drawing('0 0 24 26', TOOTH), count);
        gone.hidden = true;
        const pow = drawing('0 0 40 40', POW, 'pow');
        pow.style.display = 'none';
        el.append(pow, gone);
        f = {
          el,
          move: onChange<number>((v) => void (el.style.transform = `translateY(${v.toFixed(2)}rem)`)),
          me: onChange<boolean>((on) => void el.classList.toggle('me', on)),
          lost: onChange<number>((n) => {
            gone.hidden = n === 0;
            count.textContent = String(n);
            if (n) this.wince(id);
          }),
          brawl: onChange<boolean>((on) => void (pow.style.display = on ? '' : 'none')),
        };
        this.faces.set(id, f);
      }
      f.me(id === me);
      f.move(y);
      y += id === me ? FACE_ME : FACE;
    }
  }

  meter(value: number, lit: boolean): void {
    this.arm.set(value, lit);
  }

  /** Whose arm gets taped. */
  wear(c: CastMember): void {
    this.arm.wear(c.look.skin, c.look.jacket);
  }

  /** Once per drawn frame, for the things that run on their own clock. */
  step(dt: number): void {
    this.aside(this.fighting);
    this.callouts.step(dt);
    if (this.held && this.roll < ROLL) this.turnCard(dt);
    const { low } = this.callouts;
    this.verdict(low);
    this.help.draw(this.room && !low && !this.fighting);
  }
}

export const ordinal = (n: number): string => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`;

function tag(text: string, width: number): HTMLElement {
  return box('kd-tag', paper(width + 16, 32, width), make('span', '', text));
}

let screen: RunScreen | null = null;
/** The one run screen on the page, built when first asked for. */
export function runScreen(): RunScreen {
  if (screen) return screen;
  screen = new RunScreen();
  document.documentElement.classList.add('kd-ui');
  document.documentElement.classList.toggle('kd-calm', calm());
  screen.el.dataset.licenses = FONT_LICENSES.map((f) => f.url).join(' ');
  document.body.append(screen.el, screen.pause.el);
  watchFilm();
  for (const f of ['10px Knewave', '800 10px "Barlow Condensed"', '10px "Patrick Hand SC"']) void document.fonts.load(f);
  return screen;
}
