// Audition page: five sounds built from real recordings, each played inside a short ride next
// to the old version. Every version goes through the game's own mixer and is matched in loudness.

import index from '../assets/audition/clips.json';
import { GameAudio, RideSound, RideState, STILL, rideMix, type Voice } from './audio';
import { Bank, pickTake, type SoundName } from './audio/bank';
import type { Bus, Mixer, PlayOptions } from './audio/mixer';

const URLS = import.meta.glob<string>('/assets/audition/*.ogg', { query: '?url', import: 'default', eager: true });
type Info = { loop?: number[]; takes?: number };
const CLIPS = index as Record<string, Info>;
const RATE = 48000;
const STEP = 1 / 50;

type Version = 'old' | 'a' | 'b' | 'c';
const VERSIONS: readonly Version[] = ['old', 'a', 'b', 'c'];
const LABEL: Record<Version, string> = { old: 'Old', a: 'A', b: 'B', c: 'C' };

// ---------- clips ----------
const buffers = new Map<string, AudioBuffer[]>();
async function loadClips(): Promise<void> {
  const decoder = new OfflineAudioContext(1, 1, RATE);
  await Promise.all(Object.entries(CLIPS).map(async ([name, info]) => {
    const files = info.loop ? [name] : Array.from({ length: info.takes ?? 0 }, (_, i) => `${name}-${i + 1}`);
    buffers.set(name, await Promise.all(files.map(async (f) => {
      const res = await fetch(URLS[`/assets/audition/${f}.ogg`]);
      if (!res.ok) throw new Error(`${f} did not load`);
      return decoder.decodeAudioData(await res.arrayBuffer());
    })));
  }));
}

/** Only some of the old sounds, so a test changes one thing at a time. */
class SomeSounds extends Bank {
  constructor(private from: Bank, private allow: (n: SoundName) => boolean) { super(true); }
  override play(m: Mixer, n: SoundName, bus: Bus, o?: PlayOptions): Voice | null {
    return this.allow(n) ? this.from.play(m, n, bus, o) : null;
  }
}
const all = new Bank(true);

/** Plays the new clips through the mixer, a fresh take each time. */
class Clips {
  private last = new Map<string, number>();
  constructor(readonly mixer: Mixer) {}
  hit(name: string, o: PlayOptions = {}, bus: Bus = 'effects'): void {
    const takes = buffers.get(name)!;
    const i = pickTake(takes.length, this.last.get(name) ?? -1, Math.random());
    this.last.set(name, i);
    this.mixer.play(takes[i], bus, o);
  }
  /** Two copies from different points, one on each side, so a mono recording fills the space. */
  loop(name: string): (gain: number, rate: number, cutoff: number, pan?: number) => void {
    const [a, b] = CLIPS[name].loop!;
    const made = [0.1, 0.57].map((k) => this.mixer.protect(
      this.mixer.play(buffers.get(name)![0], 'effects', { gain: 0, loop: [a, b], offset: a + k * (b - a) })));
    return (gain, rate, cutoff, pan = 0) => made.forEach((v, i) => {
      v.setGain(gain * 0.72, 0.045);
      v.setRate(rate * (i ? 0.985 : 1), 0.06);
      v.setCutoff(cutoff, 0.05);
      v.setPan(Math.max(-1, Math.min(1, (i ? 0.7 : -0.7) + pan)), 0.06);
    });
  }
}

/** The snow under the board, from recordings. Level and brightness follow the game's own rules. */
function snow(c: Clips, v: Exclude<Version, 'old'>): (s: RideState) => void {
  const glide = c.loop(`carve-${v}-glide`), edge = c.loop(`carve-${v}-edge`);
  let last = 0;
  return (s) => {
    const m = rideMix(s), g = m['packed-glide'], e = m['packed-carve'];
    // Real recordings turn to rubber when they are sped up a lot, so pitch moves very little.
    const gentle = (r: number): number => 1 + (r - 1) * 0.3;
    glide(g.gain * 0.9, gentle(g.rate), g.cutoff);
    edge(e.gain * 0.6, gentle(e.rate), e.cutoff, e.pan);
    const now = Math.abs(s.edge);
    if (now > 0.3 && last <= 0.3 && s.grounded && !s.rail) {
      c.hit(`carve-${v}-turn`, { gain: 0.2 + 0.5 * Math.min(1, s.speed / 30), rate: 0.96 + 0.08 * Math.random(), pan: Math.sign(s.edge) * 0.3 });
    }
    last = now;
  };
}

// ---------- the five rides ----------
interface Cue { t: number; label: string; power: number }
interface Test {
  id: string; title: string; listen: string; seconds: number;
  about: Record<Version, string>;
  cues: Cue[];
  state(t: number): RideState;
  /** Makes the sound under test. Returns what to do on every step. */
  make(v: Version, a: GameAudio, c: Clips, bank: (allow: (n: SoundName) => boolean) => GameAudio['player']): (t: number, s: RideState, cues: Cue[]) => void;
  loud: number; // the loudest moment to aim for
}
const ride = (s: Partial<RideState>): RideState => ({ ...STILL, ...s });
const weave = (t: number): number => Math.sin(t * 2.1) * 0.95;
/** In the air between these times, otherwise turning gently. */
function jumps(t: number, airs: [number, number][], speed = 20): RideState {
  const air = airs.find(([a, b]) => t >= a && t < b);
  return ride({ speed, edge: air ? 0 : Math.sin(t * 1.4) * 0.45, grounded: !air, airTime: air ? t - air[0] : 0 });
}
const RAILS = [[2, 4.2], [7, 9.2]];

const TESTS: Test[] = [
  {
    id: 'carve', title: '1. Carving on packed snow', listen: 'Speed builds from slow to fast while the board swings from edge to edge.',
    about: { old: 'The rejected version, made from code.', a: 'A real snowboard, recorded while riding.', b: 'Real skis on hard snow. Brighter and crisper.', c: 'The snowboard with a dragged sled under it. Heavier and crunchier.' },
    seconds: 12, loud: -17,
    cues: Array.from({ length: 7 }, (_, i) => ({ t: 1.5 + i * (Math.PI / 2.1), label: 'turn', power: 1 })),
    state: (t) => ride({ speed: Math.min(32, 8 + t * 2.4), edge: t < 1 ? 0 : weave(t - 0.75) }),
    make(v, _a, c, bank) {
      if (v === 'old') {
        const r = bank((n) => /^(packed|body|bite|knock)/.test(n));
        return (_t, s) => r.update(s, STEP);
      }
      const r = snow(c, v);
      return (_t, s) => r(s);
    },
  },
  {
    id: 'land', title: '2. Hard landing on snow', listen: 'Three jumps, each bigger than the last.',
    about: { old: 'The rejected version, made from code.', a: 'A body dropping onto hard snow, with snow settling after.', b: 'The same with a deep thump under it and a spray of snow.', c: 'Board first: a flat slap, a crunch and a longer spray.' },
    seconds: 12, loud: -13,
    cues: [{ t: 2.8, label: 'small', power: 0.45 }, { t: 6.3, label: 'big', power: 0.75 }, { t: 10.2, label: 'huge', power: 1 }],
    state: (t) => jumps(t, [[2, 2.8], [4.9, 6.3], [8.2, 10.2]]),
    make: (v, a, c) => (_t, _s, cues) => {
      for (const q of cues) {
        if (v === 'old') a.event('land', { power: q.power });
        else c.hit(`land-${v}`, { gain: 0.4 + 0.6 * q.power, rate: 1.1 - 0.14 * q.power, cutoff: 5000 + 15000 * q.power });
      }
    },
  },
  {
    id: 'rail', title: '3. Rail grind', listen: 'Onto the rail, slide, and off again, twice. The second is faster.',
    about: { old: 'The rejected version, made from code.', a: 'A board sliding flat along a rail.', b: 'Metal scraping on metal, with the rail ringing as you hit it.', c: 'Both together.' },
    seconds: 11, loud: -15,
    cues: [{ t: 2, label: 'on', power: 0.6 }, { t: 4.2, label: 'off', power: 0.6 }, { t: 7, label: 'on', power: 1 }, { t: 9.2, label: 'off', power: 1 }],
    state(t) {
      const on = RAILS.some(([a, b]) => t >= a && t < b);
      const air = RAILS.find(([a, b]) => (t >= a - 0.5 && t < a) || (t >= b && t < b + 0.35));
      return ride({ speed: t < 5.5 ? 14 : 26, edge: on || air ? 0 : Math.sin(t * 1.4) * 0.45, rail: on ? 'metal' : null, grounded: !air, airTime: air ? 0.2 : 0 });
    },
    make(v, a, c, bank) {
      if (v === 'old') {
        const r = bank((n) => n === 'grind-metal');
        return (_t, s, cues) => {
          r.update(s, STEP);
          for (const q of cues) a.event(q.label === 'on' ? 'rail' : 'railEnd', { power: q.power });
        };
      }
      const slide = c.loop(`rail-${v}-slide`);
      return (_t, s, cues) => {
        const k = Math.min(1, s.speed / 32);
        slide(s.rail ? 0.45 + 0.5 * k : 0, 0.92 + 0.16 * k, 5000 + 15000 * k);
        for (const q of cues) c.hit(`rail-${v}-${q.label}`, { gain: 0.5 + 0.4 * q.power, rate: 0.96 + 0.08 * Math.random(), echo: 0.06 });
      };
    },
  },
  {
    id: 'punch', title: '4. Punch', listen: 'Five hits while riding: one, a quick pair, then two hard ones.',
    about: { old: 'The rejected version, made from code.', a: 'A padded body hit with a winter jacket over it.', b: 'Deep and heavy, like hitting a big bag.', c: 'A boxing glove with a sharp snap.' },
    seconds: 9, loud: -13,
    cues: [{ t: 1.8, label: 'hit', power: 0.5 }, { t: 3.3, label: 'hit', power: 0.5 }, { t: 3.65, label: 'hit', power: 0.7 }, { t: 5.4, label: 'hard', power: 1 }, { t: 7, label: 'hard', power: 1 }],
    state: (t) => jumps(t, []),
    make: (v, a, c) => (_t, _s, cues) => {
      for (const q of cues) {
        if (v === 'old') a.event('punch', { power: q.power });
        else c.hit(`punch-${v}`, { gain: 0.65 + 0.35 * q.power, rate: 1.05 - 0.08 * q.power + 0.04 * Math.random(), pan: Math.random() * 0.4 - 0.2 });
      }
    },
  },
  {
    id: 'crowd', title: '5. Crowd cheering outdoors', listen: 'You ride past fans, then cross the finish line.',
    about: { old: 'The rejected version, made from code.', a: 'A group of people outdoors.', b: 'A festival crowd, with whistles and claps.', c: 'Race fans with claps and a cowbell.' },
    seconds: 13, loud: -16,
    cues: [{ t: 1.5, label: 'fans', power: 0.5 }, { t: 7, label: 'finish', power: 1 }],
    state: (t) => jumps(t, [], t < 8 ? 24 : Math.max(4, 24 - (t - 8) * 6)),
    make: (v, a, c) => (_t, _s, cues) => {
      for (const q of cues) {
        if (v === 'old') a.event('cheer', { power: q.power });
        else c.hit(`crowd-${v}`, { gain: 0.5 + 0.5 * q.power, echo: 0.1 }, 'world');
      }
    },
  },
];

// ---------- rendering and loudness ----------
type Stepper = (t: number, s: RideState, cues: Cue[]) => void;
async function render(test: Test, build: (a: GameAudio, c: Clips, old: (allow: (n: SoundName) => boolean) => GameAudio['player']) => Stepper): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, test.seconds * RATE, RATE);
  const a = new GameAudio(ctx, all);
  const clips = new Clips(a.mixer);
  // A second rider on the same mixer that may only use some of the old sounds.
  const old = (allow: (n: SoundName) => boolean): GameAudio['player'] => new RideSound(a.mixer, new SomeSounds(all, allow), true);
  let step: Stepper;
  for (let i = 0; i < test.seconds / STEP; i++) {
    const t = i * STEP;
    void ctx.suspend(t).then(() => {
      step ??= build(a, clips, old);
      step(t, test.state(t), test.cues.filter((q) => q.t >= t - 1e-6 && q.t < t + STEP - 1e-6));
      a.frame(STEP);
      void ctx.resume();
    });
  }
  return ctx.startRendering();
}

/** Loudest 400 ms, weighted for the ear the way the broadcast standard does it. */
async function loudest(b: AudioBuffer): Promise<number> {
  const ctx = new OfflineAudioContext(2, b.length, RATE);
  const src = new AudioBufferSourceNode(ctx, { buffer: b });
  const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1500, gain: 4 });
  const low = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: -6 });
  src.connect(shelf).connect(low).connect(ctx.destination);
  src.start();
  const k = await ctx.startRendering();
  const [l, r] = [k.getChannelData(0), k.getChannelData(1)];
  const w = 0.4 * RATE;
  let sum = 0, top = 0;
  for (let i = 0; i < l.length; i++) {
    sum += l[i] ** 2 + r[i] ** 2;
    if (i >= w) sum -= l[i - w] ** 2 + r[i - w] ** 2;
    top = Math.max(top, sum);
  }
  return -0.691 + 10 * Math.log10(top / w + 1e-12);
}
const amp = (d: number): number => 10 ** (d / 20);
const BED_LOUD = -25; // the snow under a hit stays well below it

interface Ready { ride: AudioBuffer; alone: AudioBuffer; loud: number; peak: number }
const ready = new Map<string, Record<Version, Ready>>();

async function prepare(test: Test): Promise<void> {
  const solo = {} as Record<Version, AudioBuffer>;
  for (const v of VERSIONS) solo[v] = await render(test, (a, c, old) => test.make(v, a, c, old));
  // The same recorded snow lies under every version, so only the sound being judged changes.
  const bed = test.id === 'carve' ? null : await render(test, (_a, c) => { const r = snow(c, 'a'); return (_t, s) => r(s); });
  const bedGain = bed ? amp(BED_LOUD - await loudest(bed)) : 0;
  const mixes = {} as Record<Version, Ready>;
  for (const v of VERSIONS) {
    const g = amp(test.loud - await loudest(solo[v]));
    const full = new AudioBuffer({ length: solo[v].length, numberOfChannels: 2, sampleRate: RATE });
    const alone = new AudioBuffer({ length: solo[v].length, numberOfChannels: 2, sampleRate: RATE });
    let peak = 0;
    for (const ch of [0, 1]) {
      const s = solo[v].getChannelData(ch), b = bed?.getChannelData(ch), f = full.getChannelData(ch), o = alone.getChannelData(ch);
      for (let i = 0; i < s.length; i++) {
        o[i] = s[i] * g;
        f[i] = o[i] + (b ? b[i] * bedGain : 0);
        peak = Math.max(peak, Math.abs(f[i]));
      }
    }
    mixes[v] = { ride: full, alone, loud: 0, peak };
  }
  // If any version would clip, turn all of them down together so they stay matched.
  const down = Math.min(1, 0.97 / Math.max(...VERSIONS.map((v) => mixes[v].peak)));
  for (const v of VERSIONS) {
    for (const b of [mixes[v].ride, mixes[v].alone]) for (const ch of [0, 1]) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= down; }
    mixes[v].peak *= down;
    mixes[v].loud = await loudest(mixes[v].alone);
  }
  ready.set(test.id, mixes);
}

// ---------- playing ----------
const live = new AudioContext({ latencyHint: 'interactive' });
let playing: { test: Test; start: number; alone: boolean; gains: Record<Version, GainNode>; sources: AudioBufferSourceNode[] } | null = null;
const heard: Record<string, Version> = Object.fromEntries(TESTS.map((t) => [t.id, 'a']));

function stop(): void {
  if (!playing) return;
  for (const s of playing.sources) { s.onended = null; s.stop(); }
  playing = null;
  refresh();
}
function play(test: Test, alone: boolean, from = 0): void {
  stop();
  void live.resume();
  const gains = {} as Record<Version, GainNode>;
  const start = live.currentTime + 0.04;
  // All versions run together and only one is open, so switching never loses the place.
  const sources = VERSIONS.map((v) => {
    const src = new AudioBufferSourceNode(live, { buffer: ready.get(test.id)![v][alone ? 'alone' : 'ride'] });
    gains[v] = new GainNode(live, { gain: v === heard[test.id] ? 1 : 0 });
    src.connect(gains[v]).connect(live.destination);
    src.start(start, from);
    return src;
  });
  sources[0].onended = () => { playing = null; refresh(); };
  playing = { test, start: start - from, alone, gains, sources };
  refresh();
}
function choose(test: Test, v: Version): void {
  heard[test.id] = v;
  if (playing?.test === test) for (const k of VERSIONS) playing.gains[k].gain.setTargetAtTime(k === v ? 1 : 0, live.currentTime, 0.008);
  else if (ready.has(test.id)) play(test, false);
  refresh();
}

// ---------- answers ----------
type Answer = { pick: Version | 'none' | null; note: string };
const KEY = 'kd-audition-1';
const answers: Record<string, Answer> = Object.fromEntries(TESTS.map((t) => [t.id, { pick: null, note: '' }]));
try { Object.assign(answers, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start fresh */ }
const save = (): void => { try { localStorage.setItem(KEY, JSON.stringify(answers)); } catch { /* still works, just not remembered */ } };
const summary = (): string => TESTS.map((t) => {
  const { pick, note } = answers[t.id];
  return `${t.title}: ${pick === null ? 'not answered' : pick === 'none' ? 'reject all' : LABEL[pick]}${note.trim() ? `. ${note.trim()}` : ''}`;
}).join('\n');

// ---------- page ----------
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
};
const byId = (id: string): HTMLElement => document.getElementById(id)!;
const refreshers: (() => void)[] = [];
const refresh = (): void => { for (const f of refreshers) f(); byId('answers').textContent = summary(); };

for (const test of TESTS) {
  const box = el('section');
  const canvas = el('canvas');
  canvas.width = 2000; canvas.height = 220;
  const go = el('button', 'Play ride'), solo = el('button', 'Play alone');
  go.onclick = () => (playing?.test === test && !playing.alone ? stop() : play(test, false));
  solo.onclick = () => (playing?.test === test && playing.alone ? stop() : play(test, true));
  canvas.onclick = (e) => { if (ready.has(test.id)) play(test, playing?.test === test && playing.alone, (e.offsetX / canvas.clientWidth) * test.seconds); };
  const versions = VERSIONS.map((v) => { const b = el('button', LABEL[v]); b.onclick = () => choose(test, v); return b; });
  const about = el('div', '', 'about');
  const picks = (['a', 'b', 'c', 'none'] as const).map((p) => {
    const b = el('button', p === 'none' ? 'Reject all' : `Pick ${LABEL[p]}`, p === 'none' ? 'reject' : 'pick');
    b.onclick = () => { answers[test.id].pick = answers[test.id].pick === p ? null : p; save(); refresh(); };
    return [p, b] as const;
  });
  const note = el('textarea');
  note.rows = 2;
  note.placeholder = 'What is right or wrong about it';
  note.setAttribute('aria-label', `Notes on ${test.title}`);
  note.value = answers[test.id].note;
  note.oninput = () => { answers[test.id].note = note.value; save(); byId('answers').textContent = summary(); };
  const row = (name: string, ...b: HTMLElement[]): HTMLElement => { const r = el('div', '', 'row'); r.append(el('span', name), ...b); return r; };
  box.append(el('h2', test.title), el('div', test.listen), canvas, row('Ride', go, solo), row('Version', ...versions), about, row('Answer', ...picks.map(([, b]) => b)), note);
  byId('tests').append(box);
  refreshers.push(() => {
    const on = playing?.test === test;
    const ok = ready.has(test.id);
    for (const b of [go, solo, ...versions]) b.disabled = !ok;
    go.textContent = on && !playing!.alone ? 'Stop' : 'Play ride';
    solo.textContent = on && playing!.alone ? 'Stop' : 'Play alone';
    versions.forEach((b, i) => b.classList.toggle('on', heard[test.id] === VERSIONS[i]));
    about.textContent = test.about[heard[test.id]];
    for (const [p, b] of picks) b.classList.toggle('on', answers[test.id].pick === p);
    draw();
  });
  const g = canvas.getContext('2d')!;
  const draw = (): void => {
    const { width: w, height: h } = canvas;
    const x = (t: number): number => (t / test.seconds) * w;
    g.clearRect(0, 0, w, h);
    const mix = ready.get(test.id);
    if (mix) {
      // The sound itself, drawn as a hill of loudness.
      const d = mix[heard[test.id]].ride.getChannelData(0), n = 500, size = Math.floor(d.length / n);
      g.fillStyle = '#9fd0ff';
      for (let i = 0; i < n; i++) {
        let p = 0;
        for (let k = i * size; k < (i + 1) * size; k += 8) p = Math.max(p, Math.abs(d[k]));
        const y = Math.sqrt(p) * (h - 60);
        g.fillRect((i / n) * w, h - y, w / n + 1, y);
      }
    }
    g.fillStyle = '#15151d';
    g.font = '800 26px system-ui, sans-serif';
    for (const q of test.cues) { g.fillRect(x(q.t) - 2, 42, 4, h); g.fillText(q.label, Math.min(x(q.t) - 2, w - 100), 32); }
    if (playing?.test === test) { g.fillStyle = '#d8232f'; g.fillRect(x(live.currentTime - playing.start) - 4, 0, 8, h); }
  };
}
const tick = (): void => {
  if (playing) refreshers[TESTS.indexOf(playing.test)]();
  requestAnimationFrame(tick);
};
byId('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(summary()); byId('copy').textContent = 'Copied'; } catch { byId('copy').textContent = 'Select the text above and copy it'; }
  setTimeout(() => { byId('copy').textContent = 'Copy answers'; }, 2000);
};

refresh();
tick();
const done = (async () => {
  await Promise.all([loadClips(), all.load()]);
  for (const [i, t] of TESTS.entries()) {
    byId('status').textContent = `Preparing ride ${i + 1} of ${TESTS.length}.`;
    await prepare(t);
    refresh();
  }
  byId('status').textContent = 'Ready. Headphones help.';
})().catch((e: unknown) => { byId('status').textContent = `Something did not load: ${String(e)}`; throw e; });

Object.assign(window, { kdAudition: { done, ready, tests: TESTS.map((t) => t.id), now: () => playing && { id: playing.test.id, v: heard[playing.test.id] } } });
