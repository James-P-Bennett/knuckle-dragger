// The gate screen: the inside of a lift shack. A fight poster of the chosen rider, a window onto
// the real start gate, three notes for the event, and nine lift tickets on a rail.

import type * as THREE from 'three';
import { CAST, type CastMember } from '../art/cast';
import { height } from '../sim/terrain';
import { box, drawing, make, textOf } from './dom';
import { faceOf } from './faces';
import { cutEdge, keyCap, paper } from './paper';
import { PosterRider } from './poster-rider';
import { calm } from './settings';
import './select.css';

export interface Choice {
  name: string;
  line: string;
}
export interface GateChoices {
  who: CastMember;
  course: Choice;
  event: Choice;
  rivals: Choice;
}

/** The glass of the window, in the 128 by 72 layout. */
const GLASS = { x: 62.8, y: 9.9, w: 59.6, h: 24.8 };

/**
 * Points the camera at the player in the start gate, as seen through the window in the wall. Call
 * it every frame after the camera is placed, with the player at the gate and null otherwise.
 */
export function throughWindow(camera: THREE.PerspectiveCamera, at: { x: number; y: number; z: number } | null): void {
  const [w, h] = [window.innerWidth, window.innerHeight];
  const v = camera.view;
  if (!at) {
    if (v?.enabled) camera.clearViewOffset();
    return;
  }
  // A little way down the hill, looking back up, close enough to know everyone.
  camera.position.set(at.x + 1.5, height(at.x, at.z + 13) + 1.9, at.z + 13);
  camera.lookAt(at.x, at.y + 1.2, at.z);
  const rem = Math.min(w / 128, h / 72);
  const x = -Math.round((GLASS.x + GLASS.w / 2 - 64) * rem);
  const y = -Math.round((GLASS.y + GLASS.h / 2 - 36) * rem);
  if (v?.enabled && v.offsetX === x && v.offsetY === y && v.fullWidth === w && v.fullHeight === h) return;
  camera.setViewOffset(w, h, x, y, w, h);
}

/** A nickname as poster lettering: a small The, then the part that matters. */
export const lettering = (nick: string): [string, string] => (nick.startsWith('The ') ? ['The', nick.slice(4)] : ['', nick]);

/** Shrinks big lettering until it fits its box. Sizes are in rem. */
function fit(e: HTMLElement, max: number, width: number): void {
  e.style.fontSize = `${max}rem`;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const wide = e.offsetWidth / rem;
  if (wide > width) e.style.fontSize = `${((max * width) / wide).toFixed(2)}rem`;
}

class Note {
  readonly el: HTMLElement;
  private set: (v: string) => void;
  private line: (v: string) => void;

  constructor(label: string, keys: string[], seed: number) {
    const name = make('b');
    const line = make('span', 'hand');
    this.set = textOf(name);
    this.line = textOf(line);
    this.el = box('note', paper(206, 100, seed), make('i', 'pin'), box('top', make('small', '', label), box('keys', ...keys.map(keyCap))), name, line);
  }

  show(c: Choice): void {
    this.set(c.name);
    this.line(c.line);
  }
}

export class SelectScreen {
  readonly el = box('kd-select');
  private rider = new PosterRider(0.71);
  private poster: HTMLElement;
  private lead = make('small');
  private nick = make('b');
  private ride = make('div', 'ride');
  private speech = make('p', 'hand');
  private name = make('h2');
  private perk = make('p');
  private flaw = make('p', 'flaw');
  private go = make('span');
  private pips: HTMLElement[][] = [];
  private tickets = new Map<string, HTMLElement>();
  private course = new Note('Course', ['Q'], 51);
  private event = new Note('Event', ['E'], 52);
  private rivals = new Note('Rivals', ['W', 'S'], 53);
  private who: CastMember | null = null;

  constructor() {
    const stats = box('stats');
    for (const label of ['Speed', 'Tricks', 'Fight']) {
      const row = Array.from({ length: 5 }, () => make('i'));
      this.pips.push(row);
      stats.append(box('stat', make('span', '', label), ...row));
    }
    const balloon = box('balloon', drawing('0 0 100 100', '<path d="M50 2C78 1 98 18 98 48C98 82 80 98 48 98C18 98 2 82 2 50C2 18 20 3 50 2Z" vector-effect="non-scaling-stroke"/>', 'bubble'), drawing('0 0 60 50', '<path d="M4 20L54 3L26 46"/>', 'tail'), this.speech);
    balloon.querySelector('.bubble')!.setAttribute('preserveAspectRatio', 'none');
    const art = box('art', make('div', 'hatch'), this.rider.el, box('nick', this.lead, this.nick, this.ride), balloon);
    const sheet = box('inside', art, this.name, box('facts', stats, box('words', this.perk, this.flaw)), box('enter', keyCap('Enter'), this.go));
    this.poster = box('poster', paper(524, 652, 41), box('tape one', paper(110, 32, 42)), box('tape two', paper(110, 32, 43)), sheet);

    const rail = box('tickets');
    CAST.forEach((c, i) => {
      const face = make('div', 'photo');
      face.style.backgroundImage = `url(${faceOf(c.id)})`;
      const t = box('ticket', paper(70, 108, 60 + i), face, make('span', '', c.name.split(' ')[0]));
      t.style.setProperty('--tilt', `${[-2, 1, -1, 2, -1, 1, 1, -2, 2][i % 9]}deg`);
      this.tickets.set(c.id, t);
      rail.append(t);
    });
    const foot = box('foot', paper(430, 42, 44), keyCap('A'), keyCap('D'), make('span', '', 'Flip through the riders'), keyCap('F'), make('span', '', 'Spar with one rival'));
    const stage = box('stage', windowFrame(), make('h1', '', 'Pick your problem'), box('notes', this.course.el, this.event.el, this.rivals.el), make('div', 'rod'), rail, foot, this.poster);
    this.el.append(make('div', 'wall'), stage);
    this.el.hidden = true;
    void document.fonts.ready.then(() => this.letters());
    window.addEventListener('resize', () => this.letters());
  }

  show(c: GateChoices): void {
    this.course.show(c.course);
    this.event.show(c.event);
    this.rivals.show(c.rivals);
    const opening = this.el.hidden;
    this.el.hidden = false;
    this.rider.show(c.who);
    if (c.who === this.who) return;
    if (this.who) this.tickets.get(this.who.id)?.classList.remove('on');
    this.tickets.get(c.who.id)?.classList.add('on');
    this.who = c.who;
    [this.lead.textContent, this.nick.textContent] = lettering(c.who.nick);
    this.ride.textContent = c.who.ride === 'board' ? 'Snowboard' : 'Skis';
    this.speech.textContent = c.who.line;
    this.name.textContent = c.who.name;
    this.perk.textContent = c.who.perk;
    this.flaw.textContent = c.who.flaw;
    this.go.textContent = `Ride as ${c.who.name.split(' ')[0]}`;
    [c.who.speed, c.who.tricks, c.who.fight].forEach((n, k) => this.pips[k].forEach((p, i) => p.classList.toggle('on', i < n)));
    this.letters();
    // A new poster is slapped on the wall.
    if (!opening && !calm()) this.poster.animate([{ transform: 'scale(1.06) rotate(1.6deg)' }, { transform: 'none' }], { duration: 150, easing: 'cubic-bezier(.3, 1.5, .6, 1)' });
  }

  hide(): void {
    this.el.hidden = true;
    this.rider.hide();
  }

  private letters(): void {
    if (this.el.hidden) return;
    fit(this.nick, 8.4, 21.8);
    fit(this.name, 5.4, 46);
  }
}

/** The shack window: a plank frame around a hole, two bars with you in the middle pane, and snow on the sill. */
function windowFrame(): SVGSVGElement {
  const [w, h] = [640, 292];
  const hole = 'M22 21L618 23L617 269L23 268Z';
  const s = drawing(
    `0 0 ${w} 330`,
    `<path class="wood ink" fill-rule="evenodd" d="${hole}"/>
     <path class="wood ink" d="M213 20L226 21L225 271L214 270Z"/><path class="wood ink" d="M414 21L427 20L426 270L415 271Z"/>
     <path class="drift ink" d="M23 269C23 244 34 232 44 240C58 250 80 262 112 268Z"/><path class="drift ink" d="M617 269C616 252 602 244 590 252C576 260 556 264 540 269Z"/>
     <path class="drift ink" d="M-8 300C-14 288 2 280 30 283C90 277 150 288 220 281C300 276 380 288 450 281C520 277 590 286 630 281C650 281 654 296 644 304C600 313 560 305 520 314C480 308 420 312 360 305C280 314 200 304 130 312C80 306 30 312 -8 300Z"/>`,
    'window',
  );
  // The outer edge is hand cut like the paper, in real pixels instead of hundredths.
  const edge = cutEdge(w, h, 47, 2).replace(/([ML])([\d.]+) ([\d.]+)/g, (_, c, x, y) => `${c}${((x * w) / 100).toFixed(1)} ${((y * h) / 100).toFixed(1)}`);
  const frame = s.querySelector('path')!;
  frame.setAttribute('d', `${edge}${hole}`);
  return s;
}
