// Building blocks shared by the one shot recipes.
import { SR, ad, add, drive, env, filt, gain, grainSet, line, modes, osc, pink, scatter, sec, sweep, top, unit, white } from './dsp.mjs';

/** Mix parts of any length: [sound, level, start time]. Each part is scaled to its peak first. */
export function layer(...parts) {
  const n = Math.max(...parts.map(([x, , at = 0]) => x.length + sec(at)));
  const o = new Float32Array(n);
  for (const [x, g, at = 0] of parts) add(o, top(x.slice()), g, at);
  return o;
}
/** Deep hit whose pitch falls. */
export const thump = (f0, f1, d, drop = 0.05) =>
  env(osc(sec(d), (t) => f1 + (f0 - f1) * Math.exp(-t / drop)), ad(0.0015, d));
/** Short burst of noise in a band. */
export const slap = (r, f, d, q = 0.7) => filt(env(white(sec(d * 1.3), r), ad(0.0004, d)), 'bp', f, q);
/** Snow bursting outward. */
export function puff(r, d, lo = 300, hi = 3500) {
  const n = sec(d);
  const body = env(sweep(pink(n, r), 'lp', (t) => lo + (hi - lo) * Math.exp(-t * 7 / d * 0.6), 0.6), ad(0.004, d));
  const bits = env(scatter(n, r, grainSet(r, 60, 700, 4500, 0.001, 0.008), (t) => 900 * Math.exp(-4 * t / d) + 20), (t) => Math.exp(-2.2 * t / d));
  return layer([body, 1], [bits, 0.5]);
}
/** Packed snow crushed under weight. */
export function crunch(r, d, lo = 350, hi = 2600, rate = 1400) {
  const n = sec(d);
  return env(scatter(n, r, grainSet(r, 90, lo, hi, 0.002, 0.014), (t) => rate * Math.exp(-3.5 * t / d)), (t) => Math.min(1, t / 0.002) * Math.exp(-2 * t / d));
}
/** Air moving past, rising then falling in pitch. */
export function swish(r, d, lo, hi, q = 1.3, at = 0.55) {
  const f = line([[0, lo], [d * at, hi], [d, lo * 1.1]]);
  return env(sweep(pink(sec(d), r), 'bp', f, q), line([[0, 0], [d * at, 1], [d, 0]]));
}
/** Struck metal: pitches that do not line up, each dying at its own speed. */
export function metal(r, f, d, bright = 1, n = 9) {
  const hit = env(white(sec(d * 1.2), r), ad(0.0002, 0.004));
  const list = [];
  for (let i = 0; i < n; i++) {
    const k = 1 + i * r.range(0.62, 0.95) + i * i * 0.09;
    list.push([f * k, d / (1 + i * 0.45), Math.pow(0.78 * bright, i) * r.range(0.6, 1)]);
  }
  return modes(hit, list);
}
/** Struck wood: low, dry and gone at once. */
export function wood(r, f, d = 0.12) {
  const hit = env(white(sec(d * 1.4), r), ad(0.0003, 0.006));
  return modes(filt(hit, 'lp', 4500), [[f, d, 1], [f * 1.83, d * 0.7, 0.7], [f * 2.91, d * 0.45, 0.45], [f * 4.4, d * 0.25, 0.25]]);
}
/** Cloth being yanked. */
export const cloth = (r, d) => env(filt(filt(scatter(sec(d), r, grainSet(r, 60, 900, 4200, 0.002, 0.01, 0.8), 900), 'hp', 500), 'lp', 5000), line([[0, 0], [d * 0.2, 1], [d * 0.5, 0.45], [d, 0]]));
/** A clean warm tone for the interface and race cues. */
export function tone(f, d, { a = 0.003, bright = 0.25, wob = 0 } = {}) {
  const n = sec(d);
  const p = (k) => (t) => f * k * (1 + wob * Math.sin(t * 36));
  const o = env(osc(n, p(1)), ad(a, d));
  add(o, env(osc(n, p(2)), ad(a, d * 0.55)), bright);
  add(o, env(osc(n, p(3.01)), ad(a, d * 0.3)), bright * 0.5);
  return o;
}
export const note = (semi) => 440 * Math.pow(2, semi / 12); // semitones from A4

const VOWELS = { a: [760, 1200, 2600], o: [520, 900, 2500], u: [340, 820, 2350], e: [560, 1750, 2550], i: [320, 2150, 2950] };
/** A crowd: many made up voices, each with its own pitch, throat and timing. */
export function crowd(r, seconds, count, { pitch, level, vowels = ['a', 'o'], spread = 0.25, breath = 0.35, lp = 3800 }) {
  const n = sec(seconds);
  const o = new Float32Array(n);
  for (let v = 0; v < count; v++) {
    const high = r() < 0.45;
    const base = (high ? r.exp(190, 330) : r.exp(95, 175));
    const late = r() * spread;
    const vib = r.range(4, 7.5), vibd = r.range(0.004, 0.02), ph = r() * 6;
    const wob = r.range(0.9, 1.12);
    const src = osc(n, (t) => base * wob * pitch(Math.max(0, t - late), v) * (1 + vibd * Math.sin(vib * 6.28 * t + ph)), 'saw', r());
    add(src, white(n, r), breath);
    const fv = VOWELS[vowels[Math.floor(r() * vowels.length)]];
    const size = (high ? 1.15 : 1) * r.range(0.93, 1.08);
    const mouth = new Float32Array(n);
    fv.forEach((f, i) => add(mouth, filt(src, 'bp', f * size, [5, 8, 10][i]), [1, 0.7, 0.3][i]));
    env(mouth, (t) => level(Math.max(0, t - late), v, seconds));
    add(o, mouth, r.range(0.4, 1));
  }
  return filt(filt(o, 'lp', lp), 'hp', 130);
}
export { SR, ad, add, drive, env, filt, gain, grainSet, line, modes, osc, pink, scatter, sec, sweep, top, unit, white };
