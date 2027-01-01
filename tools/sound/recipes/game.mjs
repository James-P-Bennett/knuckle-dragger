// Items, race cues, the crowd, the world and the interface.
import { LOOP_FADE, TAU, mul, room, wander } from '../dsp.mjs';
import {
  ad, add, crowd, crunch, drive, env, filt, gain, grainSet, layer, line, metal, modes, note, osc, pink, puff,
  scatter, sec, slap, sweep, swish, thump, tone, top, unit, whistle, white, wood,
} from '../parts.mjs';

const shot = (name, variants, level, make, text) => ({ name, variants, level, make, note: text });
const loop = (name, seconds, level, make, text) => ({ name, loop: seconds, level, make, note: text });
const size = (s) => sec(s + LOOP_FADE);

// The game's cue tones share one scale, A minor pentatonic, so nothing ever clashes.
const A = 0, C = 3, D = 5, E = 7, G = 10;

// ---------- items ----------
const box = (r) => layer(
  [crunch(r, 0.25, 1200, 6000, 1100), 0.6], [thump(180, 90, 0.12), 0.5],
  [tone(note(A), 0.25), 0.5, 0.02], [tone(note(D), 0.25), 0.5, 0.08], [tone(note(A + 12), 0.5), 0.55, 0.14],
);
const wax = (r) => {
  const n = sec(1.9);
  const jet = env(sweep(pink(n, r), 'bp', line([[0, 250], [0.25, 1500], [1.9, 380]]), 0.7), line([[0, 0], [0.07, 1], [0.9, 0.75], [1.9, 0]]));
  const fizz = env(filt(white(n, r), 'hp', 3000), line([[0, 0], [0.1, 1], [1.5, 0]]));
  const howl = env(osc(n, line([[0, 160], [0.4, 520], [1.9, 240]]), 'saw'), line([[0, 0], [0.1, 1], [1.4, 0]]));
  return drive(layer([slap(r, 900, 0.05), 0.7], [thump(150, 45, 0.4), 0.8], [jet, 1], [fizz, 0.25], [filt(howl, 'lp', 1100), 0.25]), 1.7);
};
const snowballThrow = (r) => layer([swish(r, 0.24, 500, 2100, 1.4, 0.4), 1], [crunch(r, 0.08), 0.3]);
const snowballHit = (r) => drive(layer([puff(r, 0.4, 350, 5500), 1], [slap(r, 1000, 0.03), 0.9], [thump(200, 90, 0.1), 0.6], [crunch(r, 0.2, 500, 3500), 0.6]), 1.4);
const freeze = (r) => {
  const n = sec(1.1);
  const crackle = env(scatter(n, r, grainSet(r, 80, 2500, 11000, 0.0006, 0.005, 3), line([[0, 900], [0.3, 300], [1.1, 12]])), line([[0, 1], [1.1, 0.3]]));
  const ring = modes(gain(crackle.slice(), 0.3), [[2093, 0.3, 1], [3136, 0.28, 0.8], [4699, 0.2, 0.6], [6272, 0.15, 0.4]]);
  return layer([crackle, 0.8], [ring, 0.7], [swish(r, 0.6, 3500, 900, 1, 0.1), 0.4]);
};
const airbag = (r) => {
  const n = sec(0.7);
  const gas = env(filt(filt(white(n, r), 'hp', 700), 'lp', 6500), line([[0, 1], [0.12, 0.8], [0.7, 0]]));
  return drive(layer([slap(r, 700, 0.06), 1], [thump(170, 60, 0.3), 0.9], [gas, 0.5], [top(env(osc(n, line([[0, 90], [0.2, 260]]), 'tri'), line([[0, 0], [0.05, 1], [0.25, 0]]))), 0.35]), 1.6);
};
const bagHit = (r) => {
  const n = sec(0.5);
  const boing = env(osc(n, (t) => 130 + 70 * Math.exp(-t * 7) * Math.sin(t * 62)), ad(0.003, 0.5));
  return layer([boing, 1], [filt(slap(r, 420, 0.1), 'lp', 1100), 0.9], [puff(r, 0.3, 300, 1800), 0.3]);
};
const chomp = (r) => layer([wood(r, 820, 0.05), 1], [wood(r, 690, 0.06), 0.9, 0.09], [slap(r, 2400, 0.012), 0.5], [slap(r, 2100, 0.012), 0.5, 0.09], [tone(note(A - 12), 0.3), 0.3, 0.16], [tone(note(E - 12), 0.35), 0.35, 0.22]);
const horn = (r) => {
  const n = sec(1.7);
  const o = new Float32Array(n);
  for (const [f, g] of [[146, 1], [147.4, 0.8], [219.5, 0.7], [293, 0.4]]) add(o, osc(n, (t) => f * (1 - 0.05 * Math.exp(-t * 16)), 'saw'), g);
  const open = sweep(o, 'lp', line([[0, 300], [0.12, 1900], [1.3, 1500], [1.7, 400]]), 0.9);
  return room(drive(env(top(open), line([[0, 0], [0.05, 1], [1.35, 0.95], [1.7, 0]])), 2.4), r, { time: 1.6, wet: 0.35, lp: 2200 });
};
const avalanche = (r) => {
  const n = sec(5.2);
  const swell = line([[0, 0], [1.4, 0.8], [2.6, 1], [5.2, 0]]);
  const low = mul(filt(filt(pink(n, r), 'lp', 170), 'hp', 32), wander(n, r, 9), 0.35, 1.2);
  const mid = mul(sweep(pink(n, r), 'lp', line([[0, 300], [2.4, 1700], [5.2, 260]]), 0.7), wander(n, r, 6), 0.4, 1.15);
  const blocks = scatter(n, r, grainSet(r, 60, 70, 420, 0.03, 0.12, 0.9), line([[0, 4], [2, 34], [5.2, 2]]), 1.6);
  return drive(env(layer([low, 1], [mid, 0.75], [blocks, 0.85]), swell), 1.9);
};

// ---------- race cues ----------
const checkpoint = () => layer([tone(note(E), 0.3), 0.8], [tone(note(A + 12), 0.55), 1, 0.09]);
const count = (r) => layer([tone(note(A - 12), 0.35, { bright: 0.5 }), 1], [wood(r, 420, 0.06), 0.5]);
const go = (r) => layer(
  [tone(note(A), 0.9, { bright: 0.55 }), 1], [tone(note(E), 0.9, { bright: 0.4 }), 0.7], [tone(note(A + 12), 0.9), 0.6], [slap(r, 1600, 0.04), 0.4],
);
const gate = (r) => layer([metal(r, 310, 0.35), 0.8], [wood(r, 160, 0.14), 1], [slap(r, 1900, 0.03), 0.6], [metal(r, 520, 0.2), 0.4, 0.11]);
const finish = (r) => {
  const parts = [[A - 12, 0], [A, 0], [C, 0.13], [D, 0.26], [E, 0.39], [A + 12, 0.56], [E + 12, 0.56], [A, 0.56]].map(([s, t]) => [tone(note(s), t > 0.5 ? 1.5 : 0.35, { bright: 0.5 }), t > 0.5 ? 0.9 : 0.7, t]);
  return room(layer(...parts, [puff(r, 1.2, 400, 6000), 0.35, 0.56]), r, { time: 1, wet: 0.2, lp: 5000 });
};
const lose = (r) => room(layer([tone(note(E - 12), 0.4, { bright: 0.5 }), 0.8], [tone(note(D - 12), 0.4, { bright: 0.5 }), 0.8, 0.2], [tone(note(A - 12), 1.1, { bright: 0.5, wob: 0.006 }), 1, 0.4]), r, { time: 0.8, wet: 0.15 });
const passed = () => layer([tone(note(A), 0.16), 0.9], [tone(note(E), 0.22), 1, 0.06]);
const gotPassed = () => layer([tone(note(D), 0.16), 0.9], [tone(note(A - 12 + C), 0.24), 1, 0.06]);
// Score. The game raises the pitch of this one as the chain grows.
const combo = (r) => layer([tone(note(A), 0.22, { bright: 0.35 }), 1], [slap(r, 3800, 0.012), 0.25]);
const bank = (r) => layer(...[A, C, D, E, A + 12].map((s, i) => [tone(note(s), 0.3), 0.7 + i * 0.07, i * 0.045]), [scatter(sec(0.5), r, grainSet(r, 40, 4000, 9000, 0.002, 0.012, 5), 120), 0.2, 0.05]);
const comboLost = () => layer([tone(note(D - 12), 0.18, { bright: 0.5 }), 1], [tone(note(D - 13), 0.35, { bright: 0.5, wob: 0.015 }), 1, 0.1]);
const meterFull = (r) => {
  const n = sec(1.2);
  const rise = env(filt(osc(n, line([[0, note(A - 24)], [0.5, note(A - 12)], [1.2, note(A - 12)]]), 'saw'), 'lp', 1400), line([[0, 0], [0.45, 1], [1.2, 0]]));
  return layer([rise, 0.6], [swish(r, 0.55, 400, 4200, 1, 0.9), 0.5], ...[A, E, A + 12].map((s) => [tone(note(s), 0.8, { bright: 0.5 }), 0.6, 0.45]), [thump(140, 50, 0.3), 0.6, 0.45]);
};
const timedPop = (r) => layer([tone(note(E), 0.16), 0.8], [tone(note(E + 12), 0.28, { bright: 0.15 }), 0.7, 0.035], [swish(r, 0.3, 700, 4200, 1, 0.25), 0.4], [thump(220, 90, 0.12), 0.5]);
const perfect = (r) => layer([tone(note(A + 12), 0.5, { bright: 0.15 }), 0.8], [tone(note(E + 12), 0.7, { bright: 0.12 }), 0.9, 0.05], [metal(r, 3100, 0.4, 0.8, 4), 0.14, 0.05]);
const sketchy = (r) => {
  // Arms out, board chattering, barely holding it.
  const parts = [];
  let t = 0;
  for (let i = 0; i < 5; i++) { parts.push([layer([crunch(r, 0.09, 300, 2200), 1], [wood(r, r.range(170, 260), 0.06), 0.8]), 1 - i * 0.14, t]); t += r.range(0.055, 0.09); }
  return layer(...parts);
};
const meterOut = (r) => {
  const n = sec(0.8);
  const fall = env(filt(osc(n, line([[0, note(A - 12)], [0.8, note(A - 36)]]), 'saw'), 'lp', 1000), line([[0, 0], [0.03, 1], [0.8, 0]]));
  return layer([fall, 1], [swish(r, 0.7, 2400, 300, 1, 0.1), 0.35]);
};
const superMove = (r) => drive(layer([thump(210, 34, 0.9, 0.12), 1], [swish(r, 0.9, 250, 3000, 0.8, 0.3), 0.7], [slap(r, 1200, 0.05), 0.6], [tone(note(A - 12), 0.9, { bright: 0.9 }), 0.4], [tone(note(E - 12), 0.9, { bright: 0.9 }), 0.35]), 2);

// The long tone that covers swearing. A plain 1000 Hz sine, made to loop exactly.
const bleep = () => osc(size(1), 1000);

// ---------- crowd ----------
const murmur = (r) => {
  const n = size(5);
  const talk = crowd(r, 5 + LOOP_FADE, 46, {
    vowels: ['a', 'o', 'e', 'u', 'i'], spread: 0, breath: 0.5, lp: 2600,
    pitch: (t, v) => 1 + 0.12 * Math.sin(t * (2 + (v % 7) * 0.5) + v * 1.7),
    level: (t, v) => Math.max(0, Math.sin(t * (5 + (v % 5)) + v * 2.1)) * Math.max(0, Math.sin(t * (0.8 + (v % 4) * 0.23) + v)),
  });
  return mul(add(unit(talk, 1), unit(filt(filt(pink(n, r), 'bp', 600, 0.5), 'lp', 2400)), 0.35), wander(n, r, 2), 0.7, 1.1);
};
const claps = (r, d, rate) => filt(scatter(sec(d), r, grainSet(r, 60, 900, 2600, 0.006, 0.014, 1.4), rate, 1.3), 'lp', 5000);
const cheer = (r) => {
  const d = 3.1;
  const yell = crowd(r, d, 64, {
    vowels: ['a', 'u', 'e', 'o', 'i'], spread: 0.5, breath: 0.4, lp: 4200,
    pitch: (t, v) => 1.25 + 0.55 * Math.sin(Math.min(1, t / (0.5 + (v % 5) * 0.1)) * 1.9) - 0.13 * t,
    level: (t) => Math.min(1, t * 6) * Math.exp(-Math.max(0, t - 0.9) * 1.25),
  });
  const roar = env(filt(filt(pink(sec(d), r), 'bp', 1100, 0.5), 'lp', 4000), line([[0, 0], [0.5, 1], [1.4, 0.7], [d, 0]]));
  const hands = env(claps(r, d, 150), line([[0, 0], [0.7, 0.9], [1.9, 0.8], [d, 0]]));
  const calls = [0, 1, 2].map(() => [whistle(r, r.range(0.35, 0.6)), r.range(0.07, 0.14), r.range(0.3, 1.7)]);
  return room(layer([yell, 1], [roar, 0.3], [hands, 0.35], ...calls), r, { time: 0.9, wet: 0.2, lp: 3000 });
};
const ooh = (r) => {
  const d = 1.9;
  return room(crowd(r, d, 56, {
    vowels: ['u', 'u', 'o'], spread: 0.16, breath: 0.25, lp: 2800,
    pitch: (t) => 1.05 + 0.3 * Math.exp(-((t - 0.28) ** 2) / 0.05) - 0.2 * Math.max(0, t - 0.4),
    level: (t) => Math.min(1, t * 7) * Math.exp(-Math.max(0, t - 0.55) * 2.8),
  }), r, { time: 0.9, wet: 0.2, lp: 2500 });
};
const gasp = (r) => {
  const n = sec(0.75);
  const o = new Float32Array(n);
  for (let i = 0; i < 26; i++) {
    const late = r() * 0.1, f = r.exp(900, 2000);
    add(o, env(filt(filt(white(sec(0.5), r), 'bp', f, 2.4), 'hp', 500), line([[0, 0], [0.14, 1], [0.24, 0.3], [0.42, 0]])), 1, late);
  }
  return room(layer([o, 1], [crowd(r, 0.75, 20, { vowels: ['a'], spread: 0.12, breath: 1, pitch: (t) => 1.5 + t, level: (t) => 0.5 * Math.min(1, t * 9) * Math.exp(-t * 6) }), 0.4]), r, { time: 0.6, wet: 0.15 });
};
const cowbell = (r) => {
  // Someone shaking it, not a drummer hitting it.
  const parts = [];
  const f = r.range(560, 760);
  let t = 0;
  for (let i = 0; i < 7; i++) {
    const hit = env(white(sec(0.4), r), ad(0.0002, 0.004));
    parts.push([modes(hit, [[f, 0.22, 1], [f * 1.48, 0.2, 0.9], [f * 2.27, 0.1, 0.5], [f * 3.35, 0.07, 0.4], [f * 5.1, 0.04, 0.25]]), r.range(0.5, 1), t]);
    t += r.range(0.1, 0.145);
  }
  return room(layer(...parts), r, { time: 0.5, wet: 0.1 });
};

// ---------- the world ----------
const trees = (r) => {
  const n = size(6);
  const w = wander(n, r, 0.9), w2 = wander(n, r, 0.5);
  const i = (t) => Math.min(n - 1, sec(t));
  const needles = mul(sweep(pink(n, r), 'bp', (t) => 1500 * Math.pow(2, 0.5 * w[i(t)]), 0.7), w, 0.25, 1.1);
  const deep = mul(sweep(pink(n, r), 'bp', (t) => 340 * Math.pow(2, 0.4 * w2[i(t)]), 0.9), w2, 0.35, 1.1);
  return add(unit(needles), unit(deep), 0.7);
};
const gust = (r) => {
  const d = r.range(2.4, 3.2);
  const f = line([[0, 320], [d * 0.45, r.range(900, 1300)], [d, 300]]);
  return env(layer([sweep(pink(sec(d), r), 'bp', f, 1.2), 1], [sweep(pink(sec(d), r), 'bp', (t) => f(t) * 2.3, 2), 0.35]), line([[0, 0], [d * 0.45, 1], [d, 0]]));
};
const passBy = (r) => {
  const d = r.range(0.26, 0.38);
  return layer([swish(r, d, r.range(1300, 1700), r.range(420, 560), 0.8, 0.42), 1], [swish(r, d * 0.8, 3600, 1500, 0.9, 0.45), 0.35]);
};
const lift = (r) => {
  // A motor a long way off, and a cable running over wheels.
  const n = size(5);
  const o = new Float32Array(n);
  for (const [f, g] of [[58.2, 0.8], [87.4, 0.5], [116.4, 1], [174.6, 0.5], [232.8, 0.45], [349.2, 0.2]]) add(o, osc(n, f, 'sine', r()), g);
  const cable = filt(filt(pink(n, r), 'bp', 820, 3), 'lp', 2200);
  const wheels = scatter(n, r, grainSet(r, 30, 350, 1300, 0.006, 0.02, 3), 9, 1.5);
  const all = add(add(unit(o), unit(cable), 0.35), unit(wheels), 0.35);
  return mul(all, wander(n, r, 1.4), 0.75, 1.05);
};
const liftClank = (r) => {
  // A chair passing over a tower.
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push([metal(r, r.range(240, 330), 0.3, 0.7, 6), 1 - i * 0.18, i * r.range(0.1, 0.13)]);
  return filt(room(layer(...parts), r, { time: 1.1, wet: 0.35, lp: 1800 }), 'lp', 2400);
};
const fog = (r) => {
  // Close and padded: your own little room of air, nothing past it.
  const n = size(6);
  const hush = mul(filt(filt(pink(n, r), 'lp', 420), 'hp', 90), wander(n, r, 0.8), 0.6, 1.05);
  const mist = mul(filt(filt(white(n, r), 'bp', 5200, 0.8), 'lp', 7000), wander(n, r, 1.2), 0.3, 1.05);
  return add(unit(hush), unit(mist), 0.1);
};
const flags = (r) => {
  const n = size(4);
  const o = new Float32Array(n);
  let t = 0;
  while (t < n / 48000) {
    add(o, top(filt(slap(r, r.range(350, 900), r.range(0.02, 0.05)), 'lp', 2600)), r.range(0.3, 1), t);
    t += r.range(0.045, 0.13);
  }
  return mul(o, wander(n, r, 2), 0.3, 1.1);
};
const raven = (r) => {
  const parts = [];
  const calls = 2 + Math.floor(r() * 2);
  for (let i = 0; i < calls; i++) {
    const n = sec(0.28), f = r.range(430, 520);
    const buzz = osc(n, (t) => f * (1 + 0.25 * Math.sin(Math.min(1, t / 0.22) * 3.1)) * (1 + 0.1 * Math.sin(TAU * 74 * t)), 'saw');
    const o = new Float32Array(n);
    add(o, filt(buzz, 'bp', 1250, 3)); add(o, filt(buzz, 'bp', 2100, 4), 0.6); add(o, filt(white(n, r), 'bp', 1600, 2), 0.25);
    parts.push([env(o, line([[0, 0], [0.04, 1], [0.16, 0.8], [0.28, 0]])), 1 - i * 0.12, i * r.range(0.38, 0.46)]);
  }
  return filt(room(layer(...parts), r, { time: 1.5, wet: 0.5, lp: 2200 }), 'lp', 2800);
};

// ---------- interface ----------
// Binding clicks with a small tone inside. Short, dry, and quiet enough to hear a thousand times.
const click = (r, f, g = 1) => layer([wood(r, f, 0.035), g], [slap(r, f * 4, 0.006), 0.4 * g]);
const uiMove = (r, i) => layer([click(r, [620, 660, 590][i]), 0.9], [tone(note(E), 0.05), 0.2]);
const uiPick = (r) => layer([click(r, 420), 1], [click(r, 760), 0.8, 0.045], [tone(note(A), 0.14), 0.45, 0.045], [tone(note(E), 0.18), 0.4, 0.06]);
const uiBack = (r) => layer([click(r, 700), 0.8], [click(r, 380), 1, 0.045], [tone(note(E - 12), 0.14), 0.4, 0.045]);
const uiNo = (r) => layer([click(r, 240), 1], [click(r, 230), 0.9, 0.09], [tone(note(D - 24), 0.16, { bright: 0.6 }), 0.5], [tone(note(D - 24), 0.16, { bright: 0.6 }), 0.5, 0.09]);
const uiStart = (r) => layer([thump(170, 48, 0.45), 1], [click(r, 380), 0.8], [swish(r, 0.5, 400, 3200, 1, 0.3), 0.5], ...[A - 12, E - 12, A, E].map((s, i) => [tone(note(s), 0.8, { bright: 0.4 }), 0.45, 0.02 + i * 0.03]));
const uiTab = (r) => layer([swish(r, 0.12, 700, 2600, 1.2, 0.4), 0.6], [click(r, 520), 0.7, 0.03]);
const unlock = (r) => room(layer(...[A, D, E, A + 12, D + 12].map((s, i) => [tone(note(s), 0.7), 0.8, i * 0.075]), [metal(r, 2100, 0.6, 0.9, 5), 0.16, 0.3]), r, { time: 0.9, wet: 0.2, lp: 6000 });

export default [
  shot('item-box', 2, -17, box, 'Synthesized item box burst'),
  shot('item-wax', 1, -13, wax, 'Synthesized rocket wax boost'),
  shot('snowball-throw', 2, -21, snowballThrow, 'Synthesized snowball throw'),
  shot('snowball-hit', 3, -15, snowballHit, 'Synthesized snowball impact'),
  shot('item-slick', 1, -19, freeze, 'Synthesized ice forming'),
  shot('item-airbag', 1, -14, airbag, 'Synthesized airbag firing'),
  shot('airbag-hit', 2, -15, bagHit, 'Synthesized bounce off an airbag'),
  shot('item-mouthguard', 1, -19, chomp, 'Synthesized teeth clacking on a mouthguard'),
  shot('item-horn', 1, -13, horn, 'Synthesized avalanche horn'),
  shot('avalanche', 1, -13, avalanche, 'Synthesized small avalanche'),
  shot('checkpoint', 1, -19, checkpoint, 'Synthesized checkpoint tone'),
  shot('count', 1, -18, count, 'Synthesized countdown tone'),
  shot('go', 1, -14, go, 'Synthesized start tone'),
  shot('gate', 2, -16, gate, 'Synthesized start gate dropping'),
  shot('finish', 1, -14, finish, 'Synthesized finish flourish'),
  shot('lose', 1, -18, lose, 'Synthesized losing flourish'),
  shot('passed', 1, -22, passed, 'Synthesized gaining a place'),
  shot('got-passed', 1, -22, gotPassed, 'Synthesized losing a place'),
  shot('combo', 1, -22, combo, 'Synthesized chain step'),
  shot('combo-bank', 1, -18, bank, 'Synthesized chain scored'),
  shot('combo-lost', 1, -20, comboLost, 'Synthesized chain dropped'),
  shot('meter-full', 1, -16, meterFull, 'Synthesized full meter'),
  shot('meter-out', 1, -20, meterOut, 'Synthesized meter running out'),
  shot('pop-timed', 1, -20, timedPop, 'Synthesized accent for a well timed jump'),
  shot('perfect', 1, -19, perfect, 'Synthesized accent for a perfect landing'),
  shot('sketchy', 3, -18, sketchy, 'Synthesized board chatter of a shaky landing'),
  shot('super', 1, -11, superMove, 'Synthesized super move start'),
  loop('bleep', 1, -20, bleep, 'A 1000 Hz tone that covers swearing'),
  loop('crowd-murmur', 5, -22, murmur, 'Synthesized crowd of made up voices'),
  shot('crowd-cheer', 3, -16, cheer, 'Synthesized crowd cheer'),
  shot('crowd-ooh', 3, -17, ooh, 'Synthesized crowd reaction'),
  shot('crowd-gasp', 2, -20, gasp, 'Synthesized crowd gasp'),
  shot('cowbell', 3, -24, cowbell, 'Synthesized cowbell in the crowd'),
  loop('trees', 6, -24, trees, 'Synthesized wind in trees'),
  shot('pass-by', 4, -21, passBy, 'Synthesized rush of passing something close'),
  shot('gust', 3, -24, gust, 'Synthesized passing gust'),
  loop('lift', 5, -26, lift, 'Synthesized distant lift motor'),
  shot('lift-clank', 3, -26, liftClank, 'Synthesized lift chair passing a tower'),
  loop('fog', 6, -28, fog, 'Synthesized still air in fog'),
  loop('flags', 4, -24, flags, 'Synthesized banners flapping'),
  shot('raven', 3, -27, raven, 'Synthesized raven call, far away'),
  shot('ui-move', 3, -28, uiMove, 'Synthesized menu move'),
  shot('ui-pick', 1, -23, uiPick, 'Synthesized menu choice'),
  shot('ui-back', 1, -25, uiBack, 'Synthesized menu back'),
  shot('ui-no', 1, -24, uiNo, 'Synthesized menu refusal'),
  shot('ui-start', 1, -15, uiStart, 'Synthesized start of a run'),
  shot('ui-tab', 2, -26, uiTab, 'Synthesized menu page change'),
  shot('unlock', 1, -17, unlock, 'Synthesized achievement'),
];
