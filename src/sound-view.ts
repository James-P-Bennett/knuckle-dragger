// Demo page for the sound: a real ride you can steer, the same ride by hand with sliders,
// every event on a button, and the four volumes.

import { BUSES, GameAudio, RideState, STILL, rideStateOf, type Ride, type Surface } from './audio';
import { Input, NO_INPUT, Rider, createRider, stepRider } from './sim/rider';
import { HALF_WIDTH, KICKERS, TREES, centerX } from './sim/terrain';
import { SCRIPTS, renderRide } from './sound-render';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const audio = new GameAudio();
const ready = audio.start();

type Mode = 'auto' | 'keys' | 'hand' | 'off';
let mode: Mode = 'off';
let ride: Ride = 'board';
let snow: Surface | 'mixed' = 'packed';
let rider: Rider = createRider();
const hand = { speed: 20, edge: 0, brake: 0 };
let handAir = -1; // seconds in the air by hand, below zero on the ground

const keys = new Set<string>();
const PLAY_KEYS = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
window.addEventListener('keydown', (e) => {
  if (!PLAY_KEYS.includes(e.code) || e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  keys.add(e.code);
  if (mode !== 'keys') setMode('keys');
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// ---------- controls ----------
function buttons<T extends string>(box: HTMLElement, items: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void): () => void {
  const made = items.map(([value, text]) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => { pick(value); b.blur(); show(); };
    box.append(b);
    return [value, b] as const;
  });
  const show = (): void => made.forEach(([v, b]) => b.classList.toggle('on', v === now()));
  show();
  return show;
}
function slider(box: HTMLElement, text: string, min: number, max: number, value: number, set: (v: number) => void, unit = ''): void {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'range', min: String(min), max: String(max), step: 'any', value: String(value) });
  const out = document.createElement('output');
  const show = (): void => { out.textContent = `${Math.round(+input.value)}${unit}`; };
  input.oninput = () => { set(+input.value); show(); };
  show();
  label.append(text, input, out);
  box.append(label);
}

const showMode = buttons<Mode>($('mode'), [['auto', 'Watch a ride'], ['keys', 'Ride it yourself'], ['hand', 'By hand'], ['off', 'Stop']], () => mode, setMode);
function setMode(m: Mode): void {
  if ((m === 'auto' || m === 'keys') && (mode === 'off' || mode === 'hand')) rider = createRider();
  if (m === 'off') audio.player.stop();
  mode = m;
  showMode();
}
buttons<Ride>($('gear'), [['board', 'Snowboard'], ['ski', 'Skis']], () => ride, (v) => { ride = v; });
buttons<Surface | 'mixed'>($('snow'), [['packed', 'Packed snow'], ['powder', 'Powder'], ['ice', 'Ice'], ['mixed', 'Changes as you go']], () => snow, (v) => { snow = v; });
const useHand = (k: keyof typeof hand, scale: number) => (v: number): void => { hand[k] = v * scale; if (mode !== 'hand') setMode('hand'); };
slider($('sliders'), 'Speed', 0, 150, 72, useHand('speed', 1 / 3.6), ' km/h');
slider($('sliders'), 'Edge', -100, 100, 0, useHand('edge', 0.01), '%');
slider($('sliders'), 'Brake', 0, 100, 0, useHand('brake', 0.01), '%');
buttons<'up' | 'down'>($('air'), [['up', 'In the air'], ['down', 'On the snow']], () => (handAir >= 0 ? 'up' : 'down'), (v) => {
  handAir = v === 'up' ? 0 : -1;
  if (mode !== 'hand') setMode('hand');
});
const names = { music: 'Music', effects: 'Effects', voice: 'Voices', world: 'World' };
for (const b of BUSES) slider($('volume'), names[b], 0, 100, audio.mixer.getVolume(b) * 100, (v) => audio.mixer.setVolume(b, v / 100), '%');

// ---------- the ride ----------
/** A simple pilot that weaves down the course and jumps now and then. */
function pilot(r: Rider): Input {
  const t = r.time;
  const aim = centerX(r.pos.z + 30) + Math.sin(t * 0.55) * 16;
  const want = Math.atan2(aim - r.pos.x, 30);
  const off = want - r.yaw;
  const beat = t % 13;
  return {
    steer: r.grounded && Math.abs(off) > 0.06 ? -Math.sign(off) : 0,
    tuck: beat < 5,
    brake: beat > 10.6 && beat < 11.5,
    jump: beat > 7 && beat < 7.6,
  };
}
const held = (...k: string[]): boolean => k.some((c) => keys.has(c));
function keyInput(): Input {
  return {
    steer: (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0),
    tuck: held('KeyW', 'ArrowUp'), brake: held('KeyS', 'ArrowDown'), jump: held('Space'),
  };
}
function surfaceAt(z: number): Record<Surface, number> {
  if (snow !== 'mixed') return { packed: 0, powder: 0, ice: 0, [snow]: 1 };
  // A new surface about every 120 meters, blended over a few meters.
  const p = (z / 120) % 3;
  const near = (c: number): number => Math.max(0, Math.min(1, 8 * (0.5 - Math.abs(((p - c + 4.5) % 3) - 1.5)) + 0.5));
  return { packed: near(0), powder: near(1), ice: near(2) };
}

const STEP = 1 / 120;
let acc = 0;
let current: RideState = STILL;
function advance(dt: number): void {
  if (mode === 'off') { current = STILL; return; }
  if (mode === 'hand') {
    if (handAir >= 0) handAir += dt;
    current = { ...STILL, ...hand, ride, surface: surfaceAt(0), grounded: handAir < 0, airTime: Math.max(0, handAir) };
  } else {
    acc += dt;
    let input = NO_INPUT;
    while (acc >= STEP) {
      acc -= STEP;
      input = mode === 'auto' ? pilot(rider) : keyInput();
      stepRider(rider, input, STEP);
      if (rider.finished) rider = createRider();
    }
    current = rideStateOf(rider, mode === 'auto' ? pilot(rider) : keyInput(), ride, surfaceAt(rider.pos.z));
  }
  audio.player.update(current, dt);
}

// ---------- pictures ----------
const map = ($('map') as HTMLCanvasElement).getContext('2d')!;
function drawMap(): void {
  const { width: w, height: h } = map.canvas;
  map.fillStyle = '#f4f8ff';
  map.fillRect(0, 0, w, h);
  const k = 4.2; // pixels per meter, downhill is to the right
  const sx = (z: number): number => (z - rider.pos.z) * k + w * 0.25;
  const sy = (x: number, z: number): number => h / 2 + (x - centerX(z)) * (h / (HALF_WIDTH * 2));
  const box = (color: string, x: number, y: number, a: number, b: number): void => { map.fillStyle = color; map.fillRect(x, y, a, b); };
  for (const q of KICKERS) {
    const x = sx(q.z);
    const cx = centerX(q.z) + q.x;
    if (x > -100 && x < w) box('#ff9a3d', x, sy(cx - q.halfWidth, q.z), q.length * k, (q.halfWidth * 2 * h) / (HALF_WIDTH * 2));
  }
  for (const t of TREES) {
    const x = sx(t.z);
    if (x > -10 && x < w + 10) { map.fillStyle = '#1f6b4a'; map.beginPath(); map.arc(x, sy(t.x, t.z), 5 * t.size, 0, 7); map.fill(); }
  }
  map.save();
  map.translate(sx(rider.pos.z), sy(rider.pos.x, rider.pos.z));
  map.rotate(Math.atan2(rider.vel.x, rider.vel.z || 1));
  map.scale(rider.grounded ? 1 : 1.6, rider.grounded ? 1 : 1.6);
  box(rider.crashed > 0 ? '#15151d' : '#d8232f', -13, -4, 26, 8);
  map.restore();
}
const meter = ($('meter') as HTMLCanvasElement).getContext('2d')!;
const bins = new Uint8Array(audio.mixer.meter.frequencyBinCount);
function drawMeter(): void {
  const { width: w, height: h } = meter.canvas;
  audio.mixer.meter.getByteFrequencyData(bins);
  meter.fillStyle = '#f4f8ff';
  meter.fillRect(0, 0, w, h);
  meter.fillStyle = '#d8232f';
  const bars = 66;
  for (let i = 0; i < bars; i++) {
    const hz = 40 * Math.pow(400, i / bars);
    const v = bins[Math.min(bins.length - 1, Math.round((hz / audio.ctx.sampleRate) * 2048))] / 255;
    meter.fillRect((i * w) / bars, h - v * h, w / bars - 2, v * h);
  }
}

let frames = 0;
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  advance(dt);
  audio.frame(dt);
  drawMap();
  drawMeter();
  const air = current.grounded ? 'on the snow' : `in the air ${current.airTime.toFixed(1)} s`;
  $('state').textContent = mode === 'off' ? 'Pick a way to ride. Keys: A D steer, W tuck, S brake, Space jump.'
    : `${Math.round(current.speed * 3.6)} km/h, ${air}, ${audio.mixer.count} sounds playing`;
  frames++;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

void ready.then(() => {
  $('status').textContent = audio.bank.failed.length ? `These sounds did not load: ${audio.bank.failed.join(', ')}` : 'Everything here is built by code. Sound starts at your first click or key press.';
});

declare global {
  interface Window {
    kdSound: {
      frames(): number; ready: Promise<void>; audio: GameAudio; mode(m: Mode): void; state(): RideState;
      scripts(): string[]; render(name: string): Promise<Float32Array[]>;
    };
  }
}
window.kdSound = { frames: () => frames, ready, audio, mode: setMode, state: () => current, scripts: () => Object.keys(SCRIPTS), render: renderRide };
