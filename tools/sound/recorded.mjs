// Cuts, cleans and layers real CC0 recordings into game ready clips for the audition page.
// Usage: node tools/sound/recorded.mjs <folder with the original recordings>
// The originals are not in the repo. assets/audition/SOURCES.md lists every one with its page.
// Each sound is built from real material only: an attack, a body, a texture and a tail.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { LOOP_PAD, add, bands, buf, db, filt, gain, hitLoudness, kWeight, loudness, padLoop, peak, seamless, sec, wav } from './dsp.mjs';

const lib = process.argv[2];
if (!lib) throw new Error('Give the folder that holds the original recordings');
const out = new URL('../../assets/audition/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const sources = JSON.parse(readFileSync(`${lib}/sources.json`, 'utf8'));
const used = new Map(); // recording id to the clips it went into
let building = '';

// ---------- reading ----------
const cache = new Map();
/** One channel of a recording: 'mix', 'l' or 'r'. */
function load(id, side = 'mix') {
  const key = `${id}/${side}`;
  if (!cache.has(key)) {
    const file = readdirSync(lib).find((f) => f.startsWith(`${id}__`));
    const pan = side === 'mix' ? ['-ac', '1'] : ['-af', `pan=mono|c0=c${side === 'l' ? 0 : 1}`];
    const run = spawnSync('ffmpeg', ['-v', 'error', '-i', `${lib}/${file}`, ...pan, '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1e9 });
    if (run.status !== 0) throw new Error(String(run.stderr));
    cache.set(key, new Float32Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.length)));
  }
  if (!used.has(id)) used.set(id, new Set());
  used.get(id).add(building);
  return cache.get(key);
}

/** A piece of a recording, with rumble removed and both ends closed gently. */
function cut(id, from, to, { hp = 70, lp = 0, fadeIn = 0.003, fadeOut = 0.08, rate = 1, side = 'mix' } = {}) {
  let x = load(id, side).slice(sec(from), sec(to));
  x = filt(filt(x, 'hp', hp), 'hp', hp);
  if (lp) x = filt(filt(x, 'lp', lp), 'lp', lp);
  if (rate !== 1) x = speed(x, rate);
  const a = Math.min(sec(fadeIn), x.length), b = Math.min(sec(fadeOut), x.length);
  for (let i = 0; i < a; i++) x[i] *= Math.sin((i / a) * Math.PI / 2);
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= Math.sin((i / b) * Math.PI / 2) ** 2;
  return x;
}
/** Play faster or slower, like tape. Smooth interpolation between samples. */
function speed(x, rate) {
  const o = new Float32Array(Math.floor((x.length - 3) / rate));
  for (let i = 0; i < o.length; i++) {
    const p = i * rate, k = Math.floor(p), t = p - k;
    const a = x[k - 1] ?? 0, b = x[k], c = x[k + 1], d = x[k + 2];
    o[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  return o;
}
/** Short hits are balanced by their loudest moment, so a layer's level means the same for every take. */
const hit = (x, level) => gain(x, db(level - hitLoudness(x)));
const steady = (x, level) => gain(x, db(level - loudness(x)));
/** Put layers on one timeline. Each layer: [audio, seconds]. */
function stack(seconds, layers) {
  const o = buf(seconds);
  for (const [x, at = 0] of layers) add(o, x, 1, at);
  return o;
}
/** Hold peaks down with a fast, look ahead gain so hits stay loud without harsh clipping. */
function limit(x, ceiling) {
  const look = sec(0.002), o = new Float32Array(x.length), back = Math.exp(-1 / (0.06 * 48000));
  const need = new Float32Array(x.length).fill(1);
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > ceiling) for (let k = Math.max(0, i - look); k <= i; k++) need[k] = Math.min(need[k], ceiling / a);
  }
  let g = 1;
  for (let i = 0; i < x.length; i++) {
    g = need[i] < g ? g + (need[i] - g) * 0.08 : 1 - (1 - g) * back;
    o[i] = Math.max(-ceiling, Math.min(ceiling, x[i] * Math.min(g, 1)));
  }
  return o;
}
/** Even out slow swells, because the game sets the level itself. amount 1 is fully flat. */
function level(x, amount = 0.75, window = 0.25) {
  const k = kWeight(x), n = sec(window), o = new Float32Array(x.length);
  const c = Math.exp(-1 / (n / 2));
  let s = k.slice(0, n).reduce((a, v) => a + v * v, 0) / n;
  const e = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { s = s * c + k[i] ** 2 * (1 - c); e[i] = s; }
  s = e[x.length - 1];
  for (let i = x.length - 1; i >= 0; i--) { s = s * c + e[i] * (1 - c); e[i] = s; } // and back, so it has no lag
  const mean = Math.sqrt(e.reduce((a, v) => a + v, 0) / e.length);
  for (let i = 0; i < x.length; i++) o[i] = x[i] * Math.min(6, (mean / Math.sqrt(e[i] + 1e-12)) ** amount);
  return o;
}
/** Join pieces of recordings with equal power fades, then close the whole thing into a loop. */
function loop(pieces, fade = 0.18) {
  const f = sec(fade);
  const total = pieces.reduce((a, p) => a + p.length - f, f);
  const o = new Float32Array(total);
  let at = 0;
  for (const p of pieces) {
    for (let i = 0; i < p.length; i++) {
      const a = at === 0 ? 1 : Math.min(1, i / f), b = Math.min(1, (p.length - 1 - i) / f);
      o[at + i] += p[i] * Math.sin(a * Math.PI / 2) * (at + p.length >= total ? 1 : Math.sin(b * Math.PI / 2));
    }
    at += p.length - f;
  }
  return seamless(level(o), total / 48000 - 0.4);
}
const raw = { fadeIn: 0, fadeOut: 0 };
const run = (id, list, o = {}) => list.map(([a, b]) => steady(cut(id, a, b, { ...raw, ...o }), -24));

/** Start a hit right at its first contact, so the game never feels late. */
function snap(x) {
  const t = peak(x) * 0.12;
  const k = Math.max(0, x.findIndex((v) => Math.abs(v) > t) - sec(0.0015));
  const o = x.slice(k);
  for (let i = 0; i < 48; i++) o[i] *= i / 48;
  return o;
}

// ---------- the recordings, and the moments worth using ----------
const BOARD = 667729, SKI = 567839, SKI_PASS = 592379, SLED = 450847, FALLS = 675895, JUMPS = 845987;
const SNOW_SPLAT = 167076, DIRT_FALL = 504626, BOARD_RAIL = 655376, TRUCK_RAIL = 655371, GRIND = 262085, RAIL_HIT = 243766;
const BAG = 616953, GLOVE = 637254, GARAGE_BAG = 540131, HARD_BAG = 53985, JACKET = 413634;
const HAPPY = 675102, TEAM = 486215, FESTIVAL = 455659, BELL = 650795;

const boardGlide = () => run(BOARD, [[151.2, 156], [188.2, 194], [161.2, 165]], { hp: 90 });
const boardCarve = () => run(BOARD, [[145, 148.1], [170.6, 172.1], [265.5, 266.5], [33.3, 34.7], [104, 105.3], [69, 70.9]], { hp: 90 });
// Whole turns as they really happened, from the edge going in to the spray dying away.
const TURNS = [[17.88, 18.95], [34.0, 34.75], [69.1, 69.95], [103.95, 104.95], [269.05, 269.95], [265.95, 266.75]];
const boardTurn = (i) => hit(cut(BOARD, ...TURNS[i % TURNS.length], { hp: 90, fadeIn: 0.03, fadeOut: 0.35 }), -18);
const skiSpray = (k) => cut(SKI_PASS, ...[[0.35, 1.35], [3.95, 4.95]][k % 2], { hp: 200, fadeIn: 0.05, fadeOut: 0.5 });

const SNOW_FALLS = [5.035, 10.64, 16.585, 22.39];
const snowFall = (i) => snap(cut(FALLS, SNOW_FALLS[i], SNOW_FALLS[i] + 0.62, { hp: 45, fadeOut: 0.3 }));
const settle = (i) => cut(SNOW_SPLAT, 0.1, 1.35, { hp: 250, fadeIn: 0.03, fadeOut: 0.7, rate: [1, 0.93, 1.06, 0.97][i] });
const spray = (i) => cut(BOARD, ...[[103.95, 105.3], [269.05, 270.1], [18.1, 18.95], [265.95, 267]][i], { hp: 300, fadeIn: 0.02, fadeOut: 0.8 });
const THUMPS = [2.525, 16.34, 23.87, 22.54, 20.06]; // each one stands alone, with no second hit close behind
const thump = (i, o = {}) => snap(cut(BAG, THUMPS[i], THUMPS[i] + 0.25, { hp: 40, fadeOut: 0.15, ...o }));

const RINGS = [0.37, 0.94, 2.14, 2.82];
const ring = (i) => cut(RAIL_HIT, RINGS[i], RINGS[i] + 0.5, { hp: 200, lp: 9000, fadeOut: 0.3 });
const woodSlide = () => [0.94, 1, 1.07].flatMap((rate) => run(BOARD_RAIL, [[3.68, 4.32], [11.28, 11.97]], { hp: 120, rate }))
  .map((x) => filt(x, 'peak', 700, 1, -6)); // the board honks here, and a loop makes it obvious
const metalSlide = () => [...run(TRUCK_RAIL, [[1.95, 2.95], [5.25, 6.1], [8.75, 9.35]], { hp: 150, lp: 9000 }),
  ...run(GRIND, [[1.25, 1.85], [2.5, 3.15], [3.25, 3.85]], { hp: 120 })];

const PATS = [0.675, 3.17, 22.67, 19.38, 16.89];
const jacket = (i) => snap(cut(JACKET, PATS[i], PATS[i] + 0.2, { hp: 150, fadeOut: 0.12 }));

/** Left and right ears hear different moments of the same crowd, which is what makes it wide. */
const wide = (id, seconds, starts, o = {}) => starts.map((a) => steady(cut(id, a, a + seconds, { hp: 150, fadeIn: 0.15, fadeOut: 1.4, ...o }), -24));
const CHEERS = [[14.35, 24.0], [31.55, 41.95], [46.3, 24.0]];

const four = (f) => [0, 1, 2, 3].map((i) => () => f(i));
const CLIPS = {
  // Carving. A is a real snowboard, B is real skis on hard snow, C adds a sled for weight.
  'carve-a-glide': { loop: () => loop(boardGlide()) },
  'carve-a-edge': { loop: () => loop(boardCarve()) },
  'carve-a-turn': { takes: TURNS.map((_, i) => () => boardTurn(i)) },
  'carve-b-glide': { loop: () => loop(run(SKI, [[92, 98], [104, 109]], { hp: 120 })) },
  'carve-b-edge': { loop: () => loop(run(SKI, [[21, 24.5], [33, 35.5], [126, 131]], { hp: 120 })) },
  'carve-b-turn': { takes: [0, 1].map((i) => () => hit(skiSpray(i), -18)) },
  'carve-c-glide': { loop: () => { const a = loop(boardGlide()); return mixLoop(a, run(SLED, [[3.9, 4.9], [0.4, 1.5], [3, 3.9]]), -7); } },
  'carve-c-edge': { loop: () => { const a = loop(boardCarve()); return mixLoop(a, run(SLED, [[0.4, 1.5], [2.7, 4.4], [5.1, 6.7]]), -2); } },
  'carve-c-turn': { takes: TURNS.map((_, i) => () => stack(1.15, [[boardTurn(i)], [hit(skiSpray(i), -23), 0.08]])) },

  // Landing. A is a body dropping into hard snow, B adds weight, C is board first with spray.
  'land-a': { takes: four((i) => stack(1.3, [[hit(snowFall(i), -16)], [hit(settle(i), -32), 0.06]])) },
  'land-b': { takes: four((i) => stack(1.4, [
    [hit(snowFall(i), -17)], [hit(thump(i, { hp: 70, lp: 300, rate: 0.9 }), -18)],
    [hit(cut(DIRT_FALL, 0.37, 0.85, { hp: 60, lp: 600, rate: 0.95 }), -22), 0.012], [hit(spray(i), -27), 0.05]])) },
  'land-c': { takes: four((i) => stack(1.4, [
    [hit(cut(BOARD_RAIL, 3.295, 3.42, { hp: 90, lp: 2500, rate: [0.8, 0.86, 0.76, 0.9][i], fadeOut: 0.06 }), -19)],
    [hit(snap(cut(JUMPS, ...[[1.645, 2.0], [3.45, 3.8], [0.12, 0.45], [5.33, 5.65]][i], { hp: 60, fadeOut: 0.2 })), -20)],
    [hit(snowFall((i + 1) % 4), -19), 0.008], [hit(spray((i + 2) % 4), -22), 0.03]])) },

  // Rail. A is a board sliding flat, B is metal on metal, C is both with the rail ringing.
  'rail-a-on': { takes: [3.295, 8.5, 0.41].map((a) => () => hit(cut(BOARD_RAIL, a, a + 0.28, { hp: 80, fadeOut: 0.18 }), -17)) },
  'rail-a-slide': { loop: () => loop(woodSlide()) },
  'rail-a-off': { takes: [10.0, 11.99].map((a) => () => hit(cut(BOARD_RAIL, a, a + 0.25, { hp: 80, fadeOut: 0.15 }), -19)) },
  'rail-b-on': { takes: [0, 1, 2].map((i) => () => hit(ring(i), -17)) },
  'rail-b-slide': { loop: () => loop(metalSlide()) },
  'rail-b-off': { takes: [12.08, 14.49].map((a) => () => hit(cut(TRUCK_RAIL, a, a + 0.3, { hp: 80, fadeOut: 0.2 }), -19)) },
  'rail-c-on': { takes: [0, 1, 2].map((i) => () => stack(0.6, [[hit(ring(i), -20)], [hit(cut(BOARD_RAIL, [3.295, 8.5, 0.41][i], [3.295, 8.5, 0.41][i] + 0.28, { hp: 80 }), -18), 0.006]])) },
  'rail-c-slide': { loop: () => mixLoop(loop(woodSlide()), metalSlide(), -3) },
  'rail-c-off': { takes: [0, 1].map((i) => () => stack(0.5, [[hit(ring(3 - i), -25)], [hit(cut(BOARD_RAIL, [10.0, 11.99][i], [10.25, 12.24][i], { hp: 80 }), -19)]])) },

  // Punches. A is a padded hit on a jacket, B is heavy, C is a glove with a snap.
  'punch-a': { takes: [0, 1, 2, 3, 4].map((i) => () => stack(0.45, [[hit(thump(i), -17)], [hit(jacket(i), -19), 0.004]])) },
  'punch-b': { takes: [0.57, 0.9, 1.69, 2.13, 2.52].map((a, i) => () => stack(0.6, [
    [hit(snap(cut(GARAGE_BAG, a, a + 0.28, { hp: 45, fadeOut: 0.2 })), -18)], [hit(thump(i, { lp: 260, rate: 0.8 }), -17)], [hit(jacket((i + 2) % 5), -23), 0.006]])) },
  'punch-c': { takes: [1.025, 0.68, 2.17, 2.52, 15.09].map((a, i) => () => stack(0.5, [
    [hit(snap(cut(GLOVE, a, a + 0.22, { hp: 60, fadeOut: 0.14 })), -17)], [hit(snap(cut(HARD_BAG, [0.17, 1.25, 6.46, 7.74, 1.7][i], [0.36, 1.44, 6.62, 7.89, 1.88][i], { hp: 60, fadeOut: 0.1 })), -21), 0.003]])) },

  // Crowd. A is a group outdoors, B is a festival crowd whistling, C is race fans with a cowbell.
  'crowd-a': { takes: [0, 1, 2].map((i) => () => crowd(i, 0)) },
  'crowd-b': { takes: [0, 8, 2.6].map((a) => () => ['l', 'r'].map((side) => steady(cut(FESTIVAL, a, a + 4.4, { hp: 150, fadeIn: 0.25, fadeOut: 2, side }), -20))) },
  'crowd-c': { takes: [0, 1, 2].map((i) => () => crowd(i, 1)) },
};
function crowd(i, bells) {
  const near = wide(HAPPY, 4, CHEERS[i]), far = wide(TEAM, 4.2, [[2, 13], [7, 18], [10, 20]][i]);
  const claps = bells ? wide(FESTIVAL, 4.2, [[9, 13], [12, 16], [10, 14.5]][i], { hp: 400 }) : null;
  return [0, 1].map((c) => {
    const x = stack(4.3, [[near[c], [0, 0.05][c]], [near[1 - c].map((v) => v * 0.35)], [gain(far[c], db(-5))]]);
    if (!bells) return x;
    add(x, claps[c], db(-5));
    return add(x, steady(cut(BELL, 20.5 + i * 0.6, 23.2 + i * 0.3, { hp: 500, fadeIn: 0.05, fadeOut: 0.9 }), -24), db(c ? -6 : -12), 0.35);
  });
}
/** Lay a second set of recordings under a finished loop, closed to the same length. */
function mixLoop(a, pieces, dbUnder) {
  const b = loop(pieces);
  const o = a.slice();
  // Whole turns of the shorter loop, stretched a hair so both seams meet.
  const turns = Math.max(1, Math.round(a.length / b.length));
  const fit = speed(Float32Array.from({ length: b.length * turns + 8 }, (_, i) => b[i % b.length]), (b.length * turns) / a.length);
  const g = db(loudness(a) - loudness(b) + dbUnder);
  for (let i = 0; i < o.length; i++) o[i] += fit[Math.min(i, fit.length - 1)] * g;
  return o;
}

// ---------- writing ----------
const TARGET = { loop: -20, hit: -14 };
const HIT = /^(land|punch|rail-.-o)/;
const index = {};
for (const f of readdirSync(out)) if (f.endsWith('.ogg')) rmSync(out + f);
for (const [name, c] of Object.entries(CLIPS)) {
  building = name;
  const made = (c.loop ? [c.loop] : c.takes).map((f) => { const x = f(); return Array.isArray(x) ? x : [HIT.test(name) ? snap(x) : x]; });
  made.forEach((channels, i) => {
    const loud = Math.max(...channels.map((x) => (c.loop ? loudness(x) : hitLoudness(x))));
    channels = channels.map((x) => limit(gain(x, db((c.loop ? TARGET.loop : TARGET.hit) - loud)), db(-1.5)));
    if (channels.some((x) => x.some((v) => !Number.isFinite(v)))) throw new Error(`${name} has a bad sample`);
    const x = channels[0];
    console.log((c.loop ? name : `${name}-${i + 1}`).padEnd(16), `${(x.length / 48000).toFixed(2)}s`, `loud ${(c.loop ? loudness(x) : hitLoudness(x)).toFixed(1)}`, `peak ${(20 * Math.log10(peak(x))).toFixed(1)}`, bands(x).join(' '));
    // A take that holds a second hit sounds like a mistake in the game.
    if (HIT.test(name)) {
      const wait = 0.16; // a falling body takes this long to finish landing
      const late = peak(x.slice(sec(wait))) / peak(x);
      const start = x.findIndex((v) => Math.abs(v) > peak(x) * 0.1) / 48;
      if (late > 0.45) console.log(`   ${name}-${i + 1}: may hold a second hit, late peak ${(20 * Math.log10(late)).toFixed(1)} dB`);
      if (start > 12) console.log(`   ${name}-${i + 1}: starts ${start.toFixed(0)} ms late`);
    }
    if (c.loop) index[name] = { loop: [LOOP_PAD, LOOP_PAD + x.length / 48000] };
    const file = `${out}${name}${c.loop ? '' : `-${i + 1}`}.ogg`;
    const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-c:a', 'libopus', '-b:a', `${channels.length * 72}k`, '-application', 'audio',
      '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', file], { input: wav(c.loop ? channels.map(padLoop) : channels) });
    if (enc.status !== 0) throw new Error(String(enc.stderr));
  });
  if (!c.loop) index[name] = { takes: made.length };
}
writeFileSync(`${out}clips.json`, `${JSON.stringify(index, null, 1)}\n`);
writeFileSync(`${out}SOURCES.md`, `# Recordings used for the audition

Every clip in this folder is cut and layered from these recordings by \`tools/sound/recorded.mjs\`. Each page states Creative Commons 0.

| Recording | Author | Page | License | Used in |
| --- | --- | --- | --- | --- |
${[...used].sort((a, b) => a[0] - b[0]).map(([id, clips]) => `| ${sources[id].title} | ${sources[id].author} | ${sources[id].page} | CC0 1.0 | ${[...clips].join(', ')} |`).join('\n')}
`);
const files = readdirSync(out).filter((f) => f.endsWith('.ogg'));
console.log(files.length, 'files', (files.reduce((a, f) => a + statSync(out + f).size, 0) / 1024).toFixed(0), 'KB');
