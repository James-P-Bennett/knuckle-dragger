// The meter: athletic tape winding down the rider's forearm. When it reaches the fist the meter
// is full, the knuckles get taped too, and they have something to say.

import { drawing, onChange } from './dom';

const START = 50; // where the sleeve ends and the tape begins
const END = 318; // the wrist
const LEAN = 13; // the tape edge is slanted by this much
const ARM = 'M4 34C90 18 220 30 318 36L318 84C220 92 90 100 4 88Z';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** The same color, lighter above 1 and darker below. */
function shade(c: number, k: number): string {
  const part = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * k));
  return hex((part(16) << 16) | (part(8) << 8) | part(0));
}

function wraps(from: number, to: number): string {
  let s = '';
  for (let x = from; x < to; x += 27) s += `<path d="M${x} 110L${x + 24} 8" class="ink" stroke-width="3"/><path d="M${x + 7} 110L${x + 31} 8" class="stripe"/>`;
  return s;
}

export class ArmMeter {
  readonly el: SVGSVGElement;
  private edge: SVGElement;
  private roll: SVGElement;
  private put: (x: number) => void;
  private light: (on: boolean) => void;

  constructor() {
    const fingers = [0, 1, 2, 3].map((i) => `<rect x="${i === 3 ? 376 : 372}" y="${9 + i * 24}" width="${i === 0 || i === 3 ? 52 : 58}" height="25" rx="12" class="skin light" stroke-width="5"/>`).join('');
    const taped = [0, 1, 2, 3].map((i) => `<rect x="${i === 3 ? 379 : 377}" y="${11 + i * 24}" width="44" height="21" rx="8" fill="#fff4dc"/><text x="399" y="${30 + i * 24}">${'SEND'[i]}</text>`).join('');
    this.el = drawing(
      '-4 0 452 130',
      `<defs><clipPath id="kd-arm"><path d="${ARM}"/></clipPath><clipPath id="kd-tape"><path d="M-400 -5H${LEAN}L-${LEAN} 125H-400Z"/></clipPath></defs>
      <g stroke-linejoin="round" stroke-linecap="round" fill="none">
        <path d="${ARM}" class="skin" stroke-width="11"/>
        <path d="M310 30C330 10 370 6 398 14L404 104C372 112 332 108 310 90Z" class="skin" stroke-width="6"/>
        ${fingers}
        <path d="M326 76C340 50 368 44 394 52C406 58 402 74 390 74C374 72 362 80 352 94Z" class="skin light" stroke-width="5"/>
        <g clip-path="url(#kd-arm)">
          <path d="M70 92l9 -14M84 92l11 -17M100 91l10 -16M150 90l9 -14M165 89l10 -15M215 88l8 -13M229 87l9 -14M280 86l8 -12M293 86l8 -12" class="ink" stroke-width="2.5"/>
          <g class="tape" clip-path="url(#kd-tape)"><g class="wound"><rect x="-10" width="420" height="125" fill="#fff4dc"/>${wraps(-10, END + 20)}</g></g>
          <path d="M-10 10H${START - 4}L${START + 2} 30L${START - 5} 52L${START + 3} 74L${START - 4} 110H-10Z" class="sleeve ink" stroke-width="5"/>
        </g>
        <g class="knuckles">${taped}</g>
        <g class="roll"><path d="M-9 84C3 102 15 98 25 106" class="ink" stroke-width="17"/><path d="M-9 84C3 102 15 98 25 106" stroke="#fff4dc" stroke-width="9"/>
          <circle cx="39" cy="106" r="19" fill="#fff4dc" class="ink" stroke-width="5"/><circle cx="39" cy="106" r="8" fill="#ff6a1a" class="ink" stroke-width="4"/></g>
      </g>`,
      'kd-arm',
    );
    this.edge = this.el.querySelector('#kd-tape path')!;
    this.roll = this.el.querySelector('.roll')!;
    this.put = onChange<number>((x) => {
      this.edge.setAttribute('transform', `translate(${x} 0)`);
      this.roll.setAttribute('transform', `translate(${x} 0)`);
    });
    this.light = onChange<boolean>((on) => void this.el.classList.toggle('lit', on));
    this.set(0, false);
  }

  /** value from 0 to 1. Lit means full: super moves are on and the tape unwinds as time runs out. */
  set(value: number, lit: boolean): void {
    // Whole steps only, so the drawing is left alone while the meter is not moving.
    this.put(Math.round(START + LEAN + Math.min(1, Math.max(0, value)) * (END - START)));
    this.light(lit);
  }

  /** The rider's own arm. */
  wear(skin: number, jacket: number): void {
    this.el.style.setProperty('--skin', hex(skin));
    this.el.style.setProperty('--skin-light', shade(skin, 1.1));
    // A black suit would swallow its own ink lines, so dark cloth is drawn a little lighter.
    const light = Math.max((jacket >> 16) & 255, (jacket >> 8) & 255, jacket & 255);
    this.el.style.setProperty('--sleeve', light < 110 ? shade(jacket, 110 / Math.max(1, light)) : hex(jacket));
  }
}
