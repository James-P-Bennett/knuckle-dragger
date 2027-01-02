// The comic panel for the four hello shots: a paper page with one hole in it, the rider's name
// breaking out of the edge, and what they say in a balloon. The game plays in the hole. Everything
// is worked out from the second it is given, so stepping through a scene looks the same each time.
//
//   const frame = new PanelFrame();
//   document.body.append(frame.el);
//   frame.draw(panels, t);          // every frame, t in seconds from the start of the scene

import { CAST } from '../art/cast';
import { box, drawing, make, onChange } from './dom';
import { paper } from './paper';
import { runScreen } from './run-screen';
import { calm } from './settings';
import './panel.css';

type Point = [x: number, y: number];

/** One panel. Places are on a picture of 1280 by 720, whatever the size of the window. */
export interface Panel {
  at: number; // seconds, the cut to this panel
  until?: number; // or until the next one
  who: string; // a rider's id
  words: string;
  says?: number; // when the balloon comes up, at the cut if left out
  balloon: [x: number, y: number, width: number]; // its middle, and how wide the words may run
  mouth: Point; // what the tail points at
  name?: 'left' | 'right'; // the bottom corner for the name, left if left out
}

// Four holes, each cut a little differently, so that two panels in a row never look the same.
const HOLES: Point[][] = [
  [[40, 44], [1246, 24], [1230, 664], [26, 690]],
  [[26, 26], [1238, 46], [1254, 688], [42, 660]],
  [[44, 30], [1252, 40], [1228, 690], [30, 672]],
  [[28, 46], [1234, 26], [1250, 668], [44, 692]],
];
const line = (p: Point[]): string => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** A balloon and its tail in one line. The tail stops short of the mouth. */
export function balloon(w: number, h: number, [mx, my]: Point): string {
  const aim = Math.atan2(my / h, mx / w);
  const pts: Point[] = [];
  for (let i = 0; i <= 44; i++) {
    const a = aim + 0.17 + ((Math.PI * 2 - 0.34) * i) / 44;
    // Fuller than an egg, so the words fit into the corners.
    const r = 0.5 / (Math.abs(Math.cos(a)) ** 2.6 + Math.abs(Math.sin(a)) ** 2.6) ** (1 / 2.6);
    pts.push([Math.cos(a) * r * w, Math.sin(a) * r * h]);
  }
  const far = Math.hypot(mx, my) || 1;
  const keep = Math.max(0, far - 34) / far;
  return line([...pts, [mx * keep, my * keep]]);
}

/** From 0 to 1, past it a little and back, over this many seconds. */
const slap = (t: number, over: number): number => {
  const k = Math.min(1, Math.max(0, t / over));
  return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
};

interface Built {
  el: HTMLElement;
  name: HTMLElement;
  talk: HTMLElement;
}

export class PanelFrame {
  readonly el = box('kd-panel');
  private made: Built[] = [];
  private from: readonly Panel[] | null = null;
  private show = onChange<number>((n) => this.made.forEach((m, i) => void (m.el.hidden = i !== n)));

  constructor() {
    runScreen(); // brings the styles and the fonts
  }

  draw(panels: readonly Panel[], t: number): void {
    if (this.from !== panels) {
      this.from = panels;
      this.made = panels.map((p, i) => this.build(p, i));
      this.el.replaceChildren(...this.made.map((m) => m.el));
      this.show(-2);
    }
    let n = -1;
    panels.forEach((p, i) => t >= p.at - 1e-6 && (n = i));
    if (n >= 0 && t >= (panels[n].until ?? Infinity)) n = -1;
    this.show(n);
    if (n < 0) return;
    const { name, talk } = this.made[n];
    const p = panels[n];
    const since = calm() ? 9 : t - p.at;
    const said = calm() ? 9 : t - (p.says ?? p.at);
    const side = p.name === 'right' ? 1 : -1;
    name.style.transform = `translateX(${((1 - slap(since, 0.2)) * side * 46).toFixed(2)}rem)`;
    talk.style.transform = `scale(${slap(said, 0.14).toFixed(3)})`;
    talk.style.visibility = said < 0 || (calm() && t < (p.says ?? p.at)) ? 'hidden' : 'visible';
  }

  private build(p: Panel, i: number): Built {
    const c = CAST.find((q) => q.id === p.who)!;
    const hole = HOLES[i % HOLES.length];
    const edge = line(hole);
    const page = `M-4000 -4000H5280V4720H-4000Z${edge}`;
    const id = `kd-page-${i}`;
    const frame = drawing(
      '0 0 1280 720',
      `<clipPath id="${id}"><path d="${page}" clip-rule="evenodd"/></clipPath>
      <path d="${page}" fill="#fff4dc" fill-rule="evenodd"/>
      <g clip-path="url(#${id})"><path d="${line(hole.map(([x, y]) => [x + 12, y + 14]))}" fill="${hex(c.look.jacket)}" class="ink" stroke-width="4"/></g>
      <path d="${edge}" class="ink" stroke-width="10" fill="none"/>`,
      'page',
    );
    const [first] = c.name.split(' ');
    const big = make('b', '', first);
    const name = box(`name ${p.name ?? 'left'}`, big, box('kd-tag', paper(200, 44, 21 + i), make('span', '', c.nick)));

    const [x, y, width] = p.balloon;
    const words = make('p', '', p.words);
    words.style.maxWidth = `${width / 10}rem`;
    const talk = box('talk', words);
    talk.style.left = `${x / 10}rem`;
    talk.style.top = `${y / 10}rem`;
    const el = box('stage', frame, name, talk);
    // The balloon is drawn to the size of the words, which is known once they are on the page.
    void document.fonts.load('10px "Patrick Hand SC"').then(() => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const was = el.hidden;
      el.hidden = false;
      const [w, h] = [(words.offsetWidth * 10) / rem + 74, (words.offsetHeight * 10) / rem + 56];
      el.hidden = was;
      const shape = drawing(`0 0 10 10`, `<path d="${balloon(w, h, [p.mouth[0] - x, p.mouth[1] - y])}" fill="#fff" class="ink" stroke-width="7"/>`);
      talk.prepend(shape);
    });
    return { el, name, talk };
  }
}
