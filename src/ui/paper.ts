// Torn paper, tape and stickers: a filled shape with an uneven ink edge. Only the edge wobbles,
// never the words on top of it. The shape is drawn once and then stays put.

import { drawing, make } from './dom';

/** Numbers from 0 to 1 that are the same every time for the same seed. */
function dice(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** A box outline with a hand cut edge, in a 100 by 100 space. w and h are the real size. */
export function cutEdge(w: number, h: number, seed: number, rough = 2.2): string {
  const roll = dice(seed);
  const off = (): number => (roll() - 0.5) * 2 * rough;
  const pts: [number, number][] = [];
  const side = (x0: number, y0: number, x1: number, y1: number, length: number): void => {
    const n = Math.max(2, Math.round(length / 26));
    for (let i = 0; i < n; i++) {
      const t = (i + (i ? (roll() - 0.5) * 0.5 : 0)) / n;
      pts.push([x0 + (x1 - x0) * t + off(), y0 + (y1 - y0) * t + off()]);
    }
  };
  const m = rough + 2;
  side(m, m, w - m, m, w);
  side(w - m, m, w - m, h - m, h);
  side(w - m, h - m, m, h - m, w);
  side(m, h - m, m, m, h);
  return `M${pts.map(([x, y]) => `${((x / w) * 100).toFixed(2)} ${((y / h) * 100).toFixed(2)}`).join('L')}Z`;
}

/** A paper backing for its parent. w and h only need to be close to the real size. */
export function paper(w: number, h: number, seed: number): SVGSVGElement {
  // Small tags get a calmer edge, so it never cuts into the words.
  const rough = Math.min(2.2, h / 30);
  const s = drawing('0 0 100 100', `<path d="${cutEdge(w, h, seed, rough)}" vector-effect="non-scaling-stroke"/>`, 'kd-paper');
  s.setAttribute('preserveAspectRatio', 'none');
  return s;
}

/** A key as it looks everywhere in the game: a black block with the letter in white. */
export const keyCap = (label: string): HTMLElement => make('kbd', 'kd-key', label);
