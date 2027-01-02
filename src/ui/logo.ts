// The name of the game as big lettering that can lie on top of anything. Drawn in two layers, all
// the ink first and all the color after, so no letter's outline cuts into the next one.
//
//   const logo = new Logo();
//   document.body.append(logo.el);
//   logo.draw(t);      // seconds since it was slapped on, or null to take it away

import { box, drawing, make, onChange } from './dom';
import { paper } from './paper';
import { runScreen } from './run-screen';
import { calm } from './settings';
import './panel.css';

// How far each letter is turned in degrees and dropped in hundredths of its size. Set by eye.
const KNUCKLE: [number, number][] = [[-5, 3], [2, -2], [-3, 1], [4, -3], [-2, 2], [3, -1], [-4, 2]];
const DRAGGER: [number, number][] = [[3, 0], [-3, 3], [4, -1], [-2, 3], [2, 0], [-4, 4], [5, 1]];

function word(text: string, set: [number, number][], cls: string): HTMLElement {
  const layer = (kind: string): HTMLElement =>
    box(kind, ...[...text].map((c, i) => {
      const e = make('span', '', c);
      e.style.transform = `translateY(${set[i][1] / 100}em) rotate(${set[i][0]}deg)`;
      return e;
    }));
  const color = layer('color');
  const el = box(`word ${cls}`, layer('ink'), color);
  color.setAttribute('aria-hidden', 'true');
  return el;
}

// Four knuckles dragged through the snow. The arm leads to the right, and each furrow runs out to
// the left behind its finger.
const SCRAPE = [
  'M60 30C300 16 560 18 830 25V45C560 38 300 32 60 30Z',
  'M-10 56C240 42 540 42 830 49V69C540 62 240 60 -10 56Z',
  'M30 84C280 68 560 66 830 73V93C560 86 280 88 30 84Z',
  'M110 110C330 94 580 90 830 97V117C580 110 330 112 110 110Z',
];
const FINGERS = [0, 1, 2, 3].map((i) => `<rect x="${i === 0 || i === 3 ? 812 : 804}" y="${23 + i * 24}" width="58" height="25" rx="12" fill="#f2c49c" stroke-width="9"/>`).join('');
const FIST = `<g class="ink">
  <path d="M900 34L1060 18L1072 122L900 112Z" fill="#e9b48c" stroke-width="13"/>
  <path d="M1000 10L1100 0L1094 22L1106 44L1096 70L1108 96L1100 136L1004 130Q992 70 1000 10Z" fill="#b5482f" stroke-width="13"/>
  <path d="M930 32C910 22 870 20 842 28L838 116C870 126 912 124 934 106Z" fill="#e9b48c" stroke-width="13"/>${FINGERS}
  <path d="M908 92C896 64 868 58 842 66C828 72 832 88 846 88C862 86 874 94 884 108Z" fill="#f2c49c" stroke-width="9"/></g>`;

export class Logo {
  readonly el = box('kd-logo');
  private sheet: HTMLElement;
  private on = onChange<boolean>((v) => void (this.el.hidden = !v));
  private put = onChange<string>((v) => void (this.sheet.style.transform = v));

  /** With the line under it, or the name alone. */
  constructor(line = false) {
    runScreen(); // brings the styles and the fonts
    const scrape = drawing('0 0 1100 136', SCRAPE.map((d) => `<path d="${d}" fill="#fff4dc" class="ink" stroke-width="10"/>`).join('') + FIST, 'scrape');
    this.sheet = box('sheet', word('KNUCKLE', KNUCKLE, 'top'), word('DRAGGER', DRAGGER, 'low'), scrape);
    if (line) this.sheet.append(box('kd-tag under', paper(420, 56, 9), make('span', '', 'Board. Ski. Brawl.')));
    this.el.append(this.sheet);
    this.on(false);
  }

  draw(t: number | null): void {
    this.on(t !== null && t >= 0);
    if (t === null) return;
    // Comes down hard, rings once and then lies still.
    const k = calm() ? 1 : Math.min(1, t / 0.13);
    const ring = calm() || t < 0.13 || t > 0.45 ? 0 : Math.sin((t - 0.13) * 42) * Math.exp(-(t - 0.13) * 11);
    this.put(`scale(${(1 + 1.5 * (1 - k) ** 2 - ring * 0.05).toFixed(3)}) rotate(${(-4 + ring * 1.6 - 7 * (1 - k)).toFixed(2)}deg)`);
  }
}
