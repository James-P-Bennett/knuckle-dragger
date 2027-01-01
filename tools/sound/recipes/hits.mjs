// Jumps, landings, crashes, rails and fights.
import { LOOP_FADE, mul, room, wander } from '../dsp.mjs';
import {
  ad, add, cloth, crunch, drive, env, filt, gain, grainSet, layer, line, metal, modes, pink, puff,
  scatter, sec, slap, swish, thump, top, unit, white, wood,
} from '../parts.mjs';

const shot = (name, variants, level, make, note) => ({ name, variants, level, make, note });

const pop = (r) => layer(
  [wood(r, r.range(185, 220), 0.11), 0.9],
  [slap(r, r.range(1700, 2300), 0.02), 0.5],
  [puff(r, 0.3, 300, 4200), 0.55, 0.004],
  [thump(190, 80, 0.14), 0.6],
);
const popSkis = (r) => layer(
  [wood(r, r.range(430, 500), 0.07), 0.7],
  [wood(r, r.range(480, 560), 0.06), 0.6, r.range(0.01, 0.025)],
  [puff(r, 0.26, 400, 4800), 0.6, 0.004],
  [thump(170, 85, 0.1), 0.4],
);

const landSoft = (r) => layer([puff(r, 0.35, 220, 2600), 1], [thump(120, 62, 0.16), 0.55], [crunch(r, 0.2), 0.35]);
const landHard = (r) => drive(layer(
  [thump(150, 48, 0.3), 1], [slap(r, r.range(800, 1100), 0.05), 0.6], [wood(r, r.range(130, 160), 0.14), 0.5],
  [puff(r, 0.55, 200, 3800), 0.7, 0.003], [crunch(r, 0.35, 300, 2200), 0.55],
), 1.6);
const landBrutal = (r) => room(drive(layer(
  [thump(180, 36, 0.55, 0.07), 1], [slap(r, 620, 0.07), 0.9], [wood(r, r.range(95, 115), 0.2), 0.7],
  [crunch(r, 0.5, 200, 1800, 2200), 0.8], [puff(r, 0.95, 180, 4200), 0.75, 0.005],
  [metal(r, r.range(900, 1200), 0.12, 0.8, 5), 0.18, 0.02],
), 2.4), r, { time: 0.7, wet: 0.16, lp: 2200 });

const crash = (r) => room(drive(layer(
  [thump(140, 40, 0.45, 0.06), 1], [slap(r, 900, 0.06), 0.8], [crunch(r, 0.7, 250, 3000, 2400), 0.9],
  [puff(r, 1.2, 200, 5000), 0.8, 0.01], [thump(110, 52, 0.25), 0.6, r.range(0.16, 0.22)], [crunch(r, 0.4, 250, 2000, 1500), 0.5, 0.2],
), 2), r, { time: 0.6, wet: 0.12, lp: 2600 });
function tumble(r) {
  // One roll of a body through snow: shoulder, hip, boots.
  const parts = [];
  let t = 0;
  for (let i = 0; i < 3; i++) {
    const g = r.range(0.55, 1) * (1 - i * 0.15);
    parts.push([thump(r.range(95, 130), 50, 0.18), g, t], [crunch(r, 0.22, 250, 1900, 1100), g * 0.7, t + 0.004], [cloth(r, 0.16), 0.22, t + 0.02]);
    t += r.range(0.09, 0.17);
  }
  return drive(layer(...parts, [puff(r, 0.5, 200, 2500), 0.5, 0.02]), 1.4);
}
function gear(r) {
  // Skis, poles and bindings clattering away.
  const parts = [];
  let t = 0;
  for (let i = 0; i < 6; i++) {
    parts.push([r() < 0.55 ? wood(r, r.range(380, 760), 0.07) : metal(r, r.range(1300, 2600), 0.13, 0.9, 6), Math.pow(0.82, i) * r.range(0.5, 1), t]);
    t += r.range(0.05, 0.15) * (1 + i * 0.12);
  }
  return layer(...parts);
}
const tree = (r) => room(layer(
  [wood(r, r.range(105, 125), 0.25), 1], [thump(130, 55, 0.25), 0.8], [slap(r, 1500, 0.03), 0.5],
  [filt(crunch(r, 0.3, 900, 5000, 900), 'hp', 600), 0.35, 0.02],
  [env(puff(r, 1.1, 300, 2200), (t) => Math.min(1, t * 4)), 0.5, 0.18], // the snow comes down off the branches
), r, { time: 0.5, wet: 0.12, lp: 2000 });

// ---------- rails ----------
const railOn = (r) => layer([metal(r, r.range(390, 450), 0.5), 1], [slap(r, 2600, 0.02), 0.5], [thump(160, 90, 0.1), 0.5], [wood(r, 210, 0.08), 0.4]);
const railOff = (r) => layer([metal(r, r.range(520, 600), 0.3), 0.7], [swish(r, 0.22, 900, 3200), 0.5], [wood(r, 240, 0.07), 0.5]);
const LOOP = 3;
const N = sec(LOOP + LOOP_FADE);
function grindMetal(r) {
  const scrape = filt(filt(white(N, r), 'hp', 900), 'lp', 9000);
  mul(scrape, wander(N, r, 140), 0.25, 1.2);
  const ticks = scatter(N, r, grainSet(r, 60, 1500, 7000, 0.0005, 0.003), 260, 2.5);
  const ring = modes(add(gain(scrape.slice(), 0.12), ticks, 0.25), [
    [412, 0.12, 0.8], [873, 0.11, 1], [1391, 0.09, 0.8], [2240, 0.07, 0.8], [3475, 0.05, 0.6], [5120, 0.03, 0.4],
  ]);
  const rumble = filt(pink(N, r), 'bp', 170, 1);
  const o = new Float32Array(N);
  add(o, unit(ring), 0.9); add(o, unit(scrape), 0.5); add(o, unit(rumble), 0.35);
  return drive(mul(gain(o, 0.2), wander(N, r, 8), 0.75, 1.1), 1.3);
}
function grindWood(r) {
  const scrape = mul(filt(filt(pink(N, r), 'hp', 260), 'lp', 3600), wander(N, r, 90), 0.25, 1.2);
  const grain = scatter(N, r, grainSet(r, 60, 300, 1900, 0.003, 0.012), 190, 1.8);
  const ring = modes(add(gain(scrape.slice(), 0.1), grain, 0.3), [[168, 0.05, 1], [305, 0.045, 0.9], [540, 0.03, 0.7], [960, 0.02, 0.4]]);
  const o = new Float32Array(N);
  add(o, unit(ring), 0.9); add(o, unit(scrape), 0.6); add(o, unit(grain), 0.4);
  return drive(mul(gain(o, 0.2), wander(N, r, 7), 0.7, 1.1), 1.3);
}

function grindBox(r) {
  // Smooth plastic over a hollow box: a long low zip with very little grit.
  const zip = mul(filt(filt(pink(N, r), 'hp', 300), 'lp', 2600), wander(N, r, 45), 0.55, 1.1);
  const hollow = modes(gain(zip.slice(), 0.15), [[142, 0.07, 1], [236, 0.06, 0.9], [371, 0.045, 0.6], [598, 0.03, 0.4]]);
  const hiss = filt(filt(white(N, r), 'hp', 2800), 'lp', 7500);
  const o = new Float32Array(N);
  add(o, unit(zip), 0.9); add(o, unit(hollow), 0.8); add(o, unit(hiss), 0.16);
  return mul(o, wander(N, r, 6), 0.75, 1.1);
}
const railSwap = (r) => layer([metal(r, r.range(640, 760), 0.28, 0.9, 7), 0.8], [wood(r, r.range(260, 310), 0.07), 0.6], [slap(r, 3000, 0.015), 0.4]);
const woodOn = (r) => layer([wood(r, r.range(120, 145), 0.22), 1], [thump(150, 75, 0.16), 0.7], [slap(r, 1200, 0.03), 0.4]);

// ---------- fights ----------
const punch = (r) => drive(layer(
  [thump(r.range(190, 230), 62, 0.16, 0.03), 1], [slap(r, r.range(1300, 1900), 0.035), 0.95],
  [filt(slap(r, 480, 0.07), 'lp', 1400), 0.7], [cloth(r, 0.14), 0.22, 0.01],
), 2.2);
const knockout = (r) => room(drive(layer(
  [swish(r, 0.13, 500, 1900), 0.35],
  [thump(240, 38, 0.6, 0.06), 1, 0.1], [slap(r, 1100, 0.06), 1, 0.1], [slap(r, 3000, 0.02), 0.5, 0.1],
  [wood(r, 150, 0.15), 0.6, 0.1], [puff(r, 0.5, 250, 2500), 0.35, 0.12],
), 2.6), r, { time: 1, wet: 0.2, lp: 2600 });
const block = (r) => layer(
  [filt(slap(r, r.range(650, 850), 0.05), 'lp', 2400), 1], [thump(210, 120, 0.08), 0.7],
  [wood(r, r.range(520, 620), 0.05), 0.45], [cloth(r, 0.12), 0.3],
);
const windup = (r) => swish(r, r.range(0.22, 0.3), 350, r.range(1300, 1900), 1.5, 0.7);
const snatch = (r) => layer([cloth(r, 0.26), 1], [slap(r, 700, 0.04), 0.6, 0.03], [thump(150, 95, 0.09), 0.5, 0.03]);
const breakFree = (r) => layer([cloth(r, 0.2), 0.8], [swish(r, 0.32, 1700, 600, 1.1, 0.2), 0.8, 0.04], [slap(r, 1200, 0.03), 0.5]);

// ---------- tricks ----------
const handGrab = (r) => layer([filt(slap(r, r.range(1100, 1500), 0.03), 'lp', 3500), 1], [wood(r, r.range(230, 300), 0.07), 0.6], [cloth(r, 0.1), 0.3]);
const spin = (r) => layer([swish(r, 0.34, 420, r.range(1100, 1500), 1.6, 0.45), 1], [swish(r, 0.3, 1500, 3400, 1.1, 0.45), 0.3]);
function chopper(r) {
  // Blades for the helicopter spin. Ten beats a second so the loop is exact.
  const n = N;
  const o = new Float32Array(n);
  for (let i = 0; i < 34; i++) {
    const g = i % 2 ? 0.8 : 1;
    add(o, top(swish(r, 0.12, 260, 1250, 1, 0.35)), g, i * 0.1);
    add(o, top(thump(115, 60, 0.07)), 0.7 * g, i * 0.1 + 0.03);
  }
  return o;
}

export default [
  shot('pop-board', 4, -19, pop, 'Synthesized snap of a board leaving the snow'),
  shot('pop-skis', 4, -20, popSkis, 'Synthesized snap of skis leaving the snow'),
  shot('land-soft', 4, -20, landSoft, 'Synthesized light landing'),
  shot('land-hard', 4, -15, landHard, 'Synthesized heavy landing'),
  shot('land-brutal', 3, -11, landBrutal, 'Synthesized brutal landing'),
  shot('crash', 3, -11, crash, 'Synthesized crash into snow'),
  shot('tumble', 4, -17, tumble, 'Synthesized body rolling through snow'),
  shot('gear', 3, -22, gear, 'Synthesized clatter of loose gear'),
  shot('tree', 2, -13, tree, 'Synthesized hit on a tree with snow falling off it'),
  shot('rail-on', 3, -17, railOn, 'Synthesized landing on a rail'),
  shot('rail-off', 3, -20, railOff, 'Synthesized leaving a rail'),
  { name: 'grind-metal', loop: LOOP, level: -19, make: grindMetal, note: 'Synthesized metal rail grind' },
  { name: 'grind-wood', loop: LOOP, level: -19, make: grindWood, note: 'Synthesized wood rail grind' },
  { name: 'grind-box', loop: LOOP, level: -19, make: grindBox, note: 'Synthesized slide along a plastic box' },
  shot('rail-swap', 3, -21, railSwap, 'Synthesized change of grind on a rail'),
  shot('wood-on', 3, -17, woodOn, 'Synthesized landing on a log or box'),
  shot('punch', 5, -13, punch, 'Synthesized punch'),
  shot('knockout', 3, -9, knockout, 'Synthesized knockout punch'),
  shot('block', 4, -17, block, 'Synthesized blocked punch'),
  shot('windup', 4, -23, windup, 'Synthesized arm swing'),
  shot('snatch', 3, -18, snatch, 'Synthesized grab of a jacket'),
  shot('break-free', 2, -19, breakFree, 'Synthesized pulling away'),
  shot('hand-grab', 4, -21, handGrab, 'Synthesized glove on a board edge'),
  shot('spin', 4, -25, spin, 'Synthesized body turning in the air'),
  { name: 'chopper', loop: LOOP, level: -18, make: chopper, note: 'Synthesized rotor beat for the helicopter spin' },
];
