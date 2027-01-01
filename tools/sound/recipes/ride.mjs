// Snow under a board or skis. Each surface has three loops that the game blends live:
// glide (running flat), carve (on edge) and skid (braking or sliding sideways).

import {
  SR, LOOP_FADE, ad, add, buf, clamp, drive, env, filt, gain, grainSet, line, modes, mul,
  osc, pink, scatter, sec, sweep, top, unit, wander, white,
} from '../dsp.mjs';

const LOOP = 4.5;
const N = sec(LOOP + LOOP_FADE);
const mix = (...parts) => {
  const o = new Float32Array(N);
  for (const [x, g] of parts) add(o, x, g);
  return o;
};

/** Uneven fast shaking, the stick and slip of an edge dragging through snow. */
function rasp(r, rate, jitter, depth) {
  const o = new Float32Array(N);
  let i = 0;
  while (i < N) {
    const len = Math.max(40, Math.round((SR / rate) * (1 + r.gauss() * jitter)));
    const amp = 1 - depth * r();
    for (let k = 0; k < len && i < N; k++, i++) {
      const t = k / len;
      o[i] = amp * (1 - depth + depth * Math.exp(-3.5 * t) * Math.min(1, t * 12));
    }
  }
  return o;
}
function times(a, b) {
  const o = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = a[i] * b[i];
  return o;
}

const packed = {
  glide(r) {
    // A smooth rush with fine corn snow ticking underneath.
    const rush = filt(filt(pink(N, r), 'hp', 180), 'lp', 5200, 0.6);
    const air = filt(filt(white(N, r), 'hp', 2600), 'lp', 8500);
    const fine = scatter(N, r, grainSet(r, 160, 1400, 6500, 0.0006, 0.003), 1900);
    const low = filt(filt(pink(N, r), 'bp', 260, 0.9), 'lp', 600);
    const sway = wander(N, r, 7);
    return mul(mix([unit(rush), 0.8], [unit(air), 0.22], [unit(fine), 0.62], [unit(low), 0.45]), sway, 0.72, 1.12);
  },
  carve(r) {
    // The edge tears a groove: rough, mid heavy, full of breaking crust.
    const tear = times(filt(filt(pink(N, r), 'hp', 320), 'peak', 950, 0.8, 7), rasp(r, 74, 0.28, 0.75));
    const crust = scatter(N, r, grainSet(r, 180, 420, 2600, 0.002, 0.012, 1.1), 420);
    const fizz = scatter(N, r, grainSet(r, 160, 2400, 8500, 0.0005, 0.002), 2600);
    const groan = times(filt(pink(N, r), 'bp', 190, 1.4), rasp(r, 31, 0.3, 0.6));
    const sway = wander(N, r, 9);
    return drive(mul(gain(mix([unit(tear), 0.9], [unit(crust), 0.75], [unit(fizz), 0.35], [unit(groan), 0.45]), 0.22), sway, 0.7, 1.15), 1.4);
  },
  skid(r) {
    // Flat base shoved sideways: wide, loud and dense.
    const plow = times(filt(filt(pink(N, r), 'hp', 140), 'peak', 620, 0.7, 6), rasp(r, 48, 0.4, 0.6));
    const spray = filt(filt(white(N, r), 'hp', 1900), 'lp', 7200);
    const chunks = scatter(N, r, grainSet(r, 120, 240, 1500, 0.006, 0.03, 0.9), 150);
    const sway = wander(N, r, 11);
    return drive(mul(gain(mix([unit(plow), 1], [unit(spray), 0.42], [unit(chunks), 0.7]), 0.22), sway, 0.68, 1.15), 1.5);
  },
};

const powder = {
  glide(r) {
    // Deep and soft, like wind through a pillow. Very little on top.
    const body = filt(filt(pink(N, r), 'lp', 620, 0.6), 'hp', 70);
    const silk = filt(filt(pink(N, r), 'bp', 1500, 0.6), 'lp', 3000);
    const flakes = scatter(N, r, grainSet(r, 90, 1800, 5200, 0.001, 0.004), 260);
    const billow = wander(N, r, 3.2);
    return mul(mix([unit(body), 1], [unit(silk), 0.28], [unit(flakes), 0.1]), billow, 0.55, 1.2);
  },
  carve(r) {
    // A heavy sheet of loose snow being thrown aside.
    const sheet = sweep(pink(N, r), 'lp', ((w) => (t) => 900 + 520 * w[Math.min(N - 1, sec(t))])(wander(N, r, 5)), 0.8);
    const hiss = filt(filt(white(N, r), 'bp', 3300, 0.5), 'lp', 5500);
    const clumps = scatter(N, r, grainSet(r, 100, 120, 620, 0.01, 0.05, 0.8), 46);
    return mul(mix([unit(filt(sheet, 'hp', 90)), 1], [unit(hiss), 0.24], [unit(clumps), 0.5]), wander(N, r, 6), 0.6, 1.2);
  },
  skid(r) {
    const plow = filt(filt(pink(N, r), 'lp', 1100), 'hp', 60);
    const hiss = filt(filt(white(N, r), 'bp', 2600, 0.5), 'lp', 6000);
    const clumps = scatter(N, r, grainSet(r, 100, 90, 500, 0.015, 0.07, 0.8), 70);
    return mul(mix([unit(plow), 1], [unit(hiss), 0.34], [unit(clumps), 0.7]), wander(N, r, 8), 0.6, 1.2);
  },
};

const ice = {
  glide(r) {
    // Thin and hard. Little body, a glassy ring, and a rattle from every ripple.
    const hit = scatter(N, r, grainSet(r, 120, 2200, 9000, 0.0004, 0.0016), 900, 3);
    const ring = modes(add(gain(white(N, r), 0.03), hit, 0.5), [
      [1730, 0.02, 1], [2890, 0.016, 0.8], [4310, 0.013, 0.7], [6120, 0.01, 0.5],
    ]);
    const thin = filt(filt(white(N, r), 'hp', 1500), 'lp', 9500, 0.6);
    const hollow = times(filt(pink(N, r), 'bp', 410, 2.2), rasp(r, 27, 0.25, 0.8));
    return mul(mix([unit(ring), 0.6], [unit(thin), 0.5], [unit(hollow), 0.5]), wander(N, r, 12), 0.7, 1.12);
  },
  carve(r) {
    // A blade that will not bite: scraping, chattering, close to a squeal.
    const scrape = times(filt(white(N, r), 'hp', 900), rasp(r, 118, 0.18, 0.85));
    const ring = modes(gain(scrape, 0.2), [
      [1240, 0.03, 0.9], [2150, 0.035, 1], [3380, 0.028, 0.9], [5230, 0.02, 0.7], [7400, 0.012, 0.5],
    ]);
    const chatter = times(filt(pink(N, r), 'bp', 560, 1.5), rasp(r, 34, 0.16, 0.95));
    const chips = scatter(N, r, grainSet(r, 120, 3000, 10000, 0.0005, 0.003, 2), 320, 2.6);
    return drive(gain(mix([unit(ring), 0.85], [unit(filt(scrape, 'lp', 9000)), 0.4], [unit(chatter), 0.55], [unit(chips), 0.4]), 0.2), 1.3);
  },
  skid(r) {
    const scrape = times(filt(filt(white(N, r), 'hp', 600), 'lp', 10000), rasp(r, 92, 0.3, 0.8));
    const ring = modes(gain(scrape, 0.2), [[980, 0.03, 1], [1870, 0.03, 0.9], [3020, 0.022, 0.8], [4800, 0.016, 0.6]]);
    const chatter = times(filt(pink(N, r), 'bp', 330, 1.2), rasp(r, 23, 0.25, 0.95));
    return drive(gain(mix([unit(scrape), 0.75], [unit(ring), 0.6], [unit(chatter), 0.8]), 0.2), 1.5);
  },
};

// What you ride has its own voice. One wide plank booms. Two narrow skis flutter and clack.
function boardBody(r) {
  const bump = scatter(N, r, grainSet(r, 60, 60, 260, 0.01, 0.03, 0.8), 34, 1.6);
  const hum = modes(add(gain(pink(N, r), 0.12), bump, 0.6), [[74, 0.09, 1], [121, 0.07, 0.9], [188, 0.05, 0.7], [297, 0.035, 0.45], [452, 0.02, 0.25]]);
  return mul(filt(hum, 'hp', 48), wander(N, r, 6), 0.6, 1.15);
}
function skiBody(r) {
  const o = new Float32Array(N);
  // Two skis, slightly different lengths, never quite in step.
  for (const k of [1, 1.13]) {
    const bump = scatter(N, r, grainSet(r, 60, 260, 1200, 0.003, 0.009, 1), 27, 1.5);
    add(o, modes(add(gain(pink(N, r), 0.05), bump, 0.6), [
      [212 * k, 0.05, 0.8], [388 * k, 0.045, 1], [641 * k, 0.035, 0.8], [1120 * k, 0.02, 0.5], [1840 * k, 0.012, 0.3],
    ]));
  }
  return mul(filt(o, 'hp', 120), wander(N, r, 8), 0.55, 1.15);
}

// Wind in the ears.
function windLow(r) {
  const buffet = sweep(pink(N, r), 'lp', ((w) => (t) => 260 + 150 * w[Math.min(N - 1, sec(t))])(wander(N, r, 5)), 0.9);
  return mul(filt(buffet, 'hp', 75), wander(N, r, 4.5), 0.45, 1.2);
}
function windHigh(r) {
  const w = wander(N, r, 2.2);
  const at = (t) => w[Math.min(N - 1, sec(t))];
  const a = sweep(pink(N, r), 'bp', (t) => 820 * Math.pow(2, 0.45 * at(t)), 1.6);
  const b = sweep(pink(N, r), 'bp', (t) => 1750 * Math.pow(2, 0.35 * at(t)), 2.2);
  const c = filt(filt(white(N, r), 'hp', 2500), 'lp', 6500);
  return mul(mix([unit(a), 1], [unit(b), 0.5], [unit(c), 0.16]), wander(N, r, 3), 0.55, 1.15);
}
function airRush(r) {
  // Long air only: an open, hollow roar that swells as the ground stays away.
  const w = wander(N, r, 1.6);
  const at = (t) => w[Math.min(N - 1, sec(t))];
  const a = sweep(pink(N, r), 'bp', (t) => 430 * Math.pow(2, 0.4 * at(t)), 1.1);
  const b = sweep(pink(N, r), 'bp', (t) => 1150 * Math.pow(2, -0.4 * at(t)), 2.6);
  return mul(mix([unit(a), 1], [unit(b), 0.55]), wander(N, r, 9), 0.6, 1.1);
}

// Short accents that keep the loops from ever feeling like loops.
function boardKnock(r) {
  const x = buf(0.16);
  const hit = env(white(x.length, r), ad(0.0004, 0.012));
  add(x, modes(filt(hit, 'lp', 1800), [[r.range(88, 120), 0.11, 1], [r.range(170, 240), 0.08, 0.8], [r.range(330, 430), 0.05, 0.5], [r.range(700, 900), 0.025, 0.25]]));
  return top(add(x, filt(hit, 'bp', 2200, 0.7), 0.15));
}
function skiKnock(r) {
  const x = buf(0.14);
  for (const at of [0, r.range(0.012, 0.035)]) {
    const hit = env(white(sec(0.1), r), ad(0.0003, 0.007));
    add(x, modes(hit, [[r.range(300, 380), 0.05, 0.7], [r.range(620, 760), 0.045, 1], [r.range(1150, 1450), 0.03, 0.7], [r.range(2300, 2900), 0.015, 0.4]]), r.range(0.6, 1), at);
  }
  return top(x);
}
function bite(r) {
  // The moment an edge sets: a quick rising crunch.
  const n = sec(0.34);
  const rip = sweep(pink(n, r), 'bp', line([[0, 500], [0.12, r.range(1400, 1900)], [0.34, 900]]), 0.8);
  const crunch = scatter(n, r, grainSet(r, 80, 450, 3200, 0.002, 0.01), line([[0, 200], [0.06, 1300], [0.2, 300], [0.34, 0]]));
  const o = add(unit(rip, 0.8), unit(crunch), 1);
  return env(o, (t) => line([[0, 0], [0.05, 1], [0.13, 0.6], [0.34, 0]])(t));
}

const loop = (name, make, note, level = -20) => ({ name, loop: LOOP, level, make, note, rate: 48 });
const surf = (s, set) => ['glide', 'carve', 'skid'].map((k) => loop(`${s}-${k}`, set[k], `Synthesized ${s} snow, ${k} layer`));

export default [
  ...surf('packed', packed),
  ...surf('powder', powder),
  ...surf('ice', ice),
  loop('body-board', boardBody, 'Synthesized resonance of one wide board'),
  loop('body-ski', skiBody, 'Synthesized resonance of two skis'),
  loop('wind-low', windLow, 'Synthesized wind, low buffeting'),
  loop('wind-high', windHigh, 'Synthesized wind, high whistle'),
  loop('air-rush', airRush, 'Synthesized rush of long air time'),
  { name: 'knock-board', variants: 4, level: -33, make: boardKnock, note: 'Synthesized bump through a board' },
  { name: 'knock-ski', variants: 4, level: -33, make: skiKnock, note: 'Synthesized clack of two skis' },
  { name: 'bite', variants: 4, level: -21, make: bite, note: 'Synthesized edge setting into snow' },
];
