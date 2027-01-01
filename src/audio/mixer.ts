// The mixer. Every sound in the game goes through here: four volumes the player can set,
// ducking so voices and big moments stay clear, and placement in the world.
// It takes any audio context, so the same code can render to a file in tests.

export type Bus = 'music' | 'effects' | 'voice' | 'world';
export const BUSES: readonly Bus[] = ['music', 'effects', 'voice', 'world'];

export interface Point { x: number; y: number; z: number }

/** Where the camera is and which way is right on screen. */
export interface Listener { pos: Point; right: Point }

export interface Placement { gain: number; pan: number; cutoff: number }

const NEAR = 7; // meters inside which a sound is at full level
const FAR = 160; // meters past which it is silent
const OPEN = 20000;

/** Level, left and right position, and dullness of a sound somewhere in the world. */
export function place(l: Listener, p: Point): Placement {
  const dx = p.x - l.pos.x;
  const dy = p.y - l.pos.y;
  const dz = p.z - l.pos.z;
  const d = Math.hypot(dx, dy, dz);
  if (d >= FAR) return { gain: 0, pan: 0, cutoff: 800 };
  const fall = NEAR / Math.max(NEAR, d);
  const edge = Math.min(1, (FAR - d) / (FAR * 0.25)); // reach true silence smoothly
  const side = d > 0.01 ? (dx * l.right.x + dy * l.right.y + dz * l.right.z) / d : 0;
  // Close sounds stay near the middle, so a rival passing the camera does not flip sides in one frame.
  const width = Math.min(1, d / 6);
  return {
    gain: fall * edge,
    pan: Math.max(-1, Math.min(1, side * width * 0.85)),
    cutoff: Math.max(900, OPEN * Math.exp(-Math.max(0, d - NEAR) / 38)),
  };
}

export type DuckLevels = Partial<Record<Bus, number>>;
interface Duck { levels: DuckLevels; until: number; attack: number; release: number }

/** What the music and the rest do while something important is heard. 1 is no change. */
export const DUCKS = {
  voice: { music: 0.5, effects: 0.72, world: 0.6 },
  bigHit: { music: 0.35, world: 0.4 },
  knockout: { music: 0.15, world: 0.25 },
} satisfies Record<string, DuckLevels>;

/** The lowest level any live duck asks for. */
export function duckTarget(bus: Bus, ducks: readonly Duck[], now: number): number {
  let v = 1;
  for (const d of ducks) if (now < d.until) v = Math.min(v, d.levels[bus] ?? 1);
  return v;
}

export interface PlayOptions {
  gain?: number;
  rate?: number;
  pan?: number; // -1 left to 1 right, for sounds with no place in the world
  at?: Point; // a place in the world, wins over pan
  delay?: number; // seconds from now
  loop?: readonly [number, number]; // start and end of the seamless part
  offset?: number;
  echo?: number; // 0 to 1, how much bounces off the mountain
  cutoff?: number; // hertz, for muffled sounds
  fadeIn?: number;
  seconds?: number; // stop cleanly after this long
}

export interface Voice {
  /** Move the sound. Call it every frame for anything that travels. */
  move(p: Point): void;
  setGain(g: number, seconds?: number): void;
  setRate(r: number, seconds?: number): void;
  setCutoff(hz: number, seconds?: number): void;
  setPan(p: number, seconds?: number): void;
  stop(fade?: number): void;
  readonly playing: boolean;
  /** Runs once when the sound ends or is stopped. */
  ended: (() => void) | null;
}

/** Only touch an audio control when it really moves. Keeps the event lists short. */
class Smooth {
  private last: number;
  constructor(private param: AudioParam, private ctx: BaseAudioContext, value: number) {
    this.last = value;
    param.value = value;
  }
  to(value: number, tau: number): void {
    if (Math.abs(value - this.last) <= Math.max(1e-4, Math.abs(this.last) * 0.004)) return;
    this.last = value;
    this.param.setTargetAtTime(value, this.ctx.currentTime, Math.max(0.002, tau));
  }
}

const MAX_ONE_SHOTS = 48;

export class Mixer {
  readonly ctx: BaseAudioContext;
  private volume: Record<Bus, GainNode>;
  private ducker: Record<Bus, Smooth>;
  private input: Record<Bus, AudioNode>;
  private master: GainNode;
  private echoIn: GainNode;
  private musicTone: BiquadFilterNode;
  private musicSmooth: Smooth;
  private worldTone: BiquadFilterNode;
  private worldSmooth: Smooth;
  private ducks: Duck[] = [];
  private levels: Record<Bus, number> = { music: 1, effects: 1, voice: 1, world: 1 };
  private live = new Set<Voice>();
  private ears: Listener = { pos: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } };
  readonly meter: AnalyserNode;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    // A gentle squeeze, then a hard stop just under full scale.
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -14;
    glue.knee.value = 10;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.012;
    glue.release.value = 0.22;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -4;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.08;
    const trim = ctx.createGain();
    trim.gain.value = 0.72; // browsers add make up gain inside the compressor, this takes it back out
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 2048;
    this.master.connect(glue).connect(limit).connect(trim).connect(this.meter).connect(ctx.destination);

    const volume = {} as Record<Bus, GainNode>;
    const ducker = {} as Record<Bus, Smooth>;
    const input = {} as Record<Bus, AudioNode>;
    for (const b of BUSES) {
      const v = ctx.createGain();
      const d = ctx.createGain();
      d.connect(v).connect(this.master);
      volume[b] = v;
      ducker[b] = new Smooth(d.gain, ctx, 1);
      input[b] = d;
    }
    this.musicTone = this.lowpass();
    this.musicTone.connect(input.music);
    input.music = this.musicTone;
    this.musicSmooth = new Smooth(this.musicTone.frequency, ctx, OPEN);
    this.worldTone = this.lowpass();
    this.worldTone.connect(input.world);
    input.world = this.worldTone;
    this.worldSmooth = new Smooth(this.worldTone.frequency, ctx, OPEN);
    this.volume = volume;
    this.ducker = ducker;
    this.input = input;

    // One shared echo off the mountainside.
    this.echoIn = ctx.createGain();
    const echo = ctx.createConvolver();
    echo.buffer = mountainEcho(ctx);
    this.echoIn.connect(echo).connect(volume.effects);
  }

  private lowpass(): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = OPEN;
    f.Q.value = 0.5;
    return f;
  }

  /** Where music layers and anything custom should connect. */
  bus(b: Bus): AudioNode {
    return this.input[b];
  }

  setVolume(b: Bus, v: number): void {
    this.levels[b] = Math.max(0, Math.min(1, v));
    // Squared, so the slider feels even to the ear.
    this.volume[b].gain.setTargetAtTime(this.levels[b] ** 2, this.ctx.currentTime, 0.02);
  }
  getVolume(b: Bus): number {
    return this.levels[b];
  }
  setMasterVolume(v: number): void {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) ** 2, this.ctx.currentTime, 0.02);
  }

  /** Close the music down to a muffle (low hertz) or open it back up. */
  setMusicTone(hz: number, seconds = 0.2): void {
    this.musicSmooth.to(Math.min(OPEN, hz), seconds);
  }
  setWorldTone(hz: number, seconds = 0.5): void {
    this.worldSmooth.to(Math.min(OPEN, hz), seconds);
  }

  /** Pull other buses down for a while. Overlapping ducks take the deepest, they never stack.
   *  Call what it returns to let go early. */
  duck(levels: DuckLevels, seconds: number, attack = 0.06, release = 0.35): () => void {
    const d: Duck = { levels, until: this.ctx.currentTime + seconds, attack, release };
    this.ducks.push(d);
    return () => { d.until = Math.min(d.until, this.ctx.currentTime); };
  }

  setListener(l: Listener): void {
    this.ears = l;
  }

  /** Call once a frame. */
  update(): void {
    const now = this.ctx.currentTime;
    for (const b of BUSES) {
      const target = duckTarget(b, this.ducks, now);
      let tau = 0.35;
      for (const d of this.ducks) tau = now < d.until ? Math.min(tau, d.attack) : Math.min(tau, d.release);
      this.ducker[b].to(target, tau);
    }
    // Keep a finished duck one release longer, so its own release speed is the one used.
    this.ducks = this.ducks.filter((d) => now < d.until + d.release);
  }

  /** False until the first key press. Short sounds asked for before that are dropped, not saved up. */
  get awake(): boolean {
    return this.ctx.state === 'running' || this.ctx instanceof OfflineAudioContext;
  }

  get count(): number {
    return this.live.size;
  }

  play(buffer: AudioBuffer, bus: Bus, o: PlayOptions = {}): Voice {
    const ctx = this.ctx;
    const when = ctx.currentTime + (o.delay ?? 0);
    const spot = o.at ? place(this.ears, o.at) : { gain: 1, pan: o.pan ?? 0, cutoff: OPEN };
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rate = new Smooth(src.playbackRate, ctx, o.rate ?? 1);
    const tone = this.lowpass();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    let level = o.gain ?? 1;
    let cut = o.cutoff ?? OPEN;
    let spotGain = spot.gain;
    let spotCut = spot.cutoff;
    const toneS = new Smooth(tone.frequency, ctx, Math.min(cut, spotCut));
    const gainS = new Smooth(gain.gain, ctx, o.fadeIn ? 0 : level * spotGain);
    if (o.fadeIn) gainS.to(level * spotGain, o.fadeIn / 3);
    const panS = new Smooth(pan.pan, ctx, spot.pan);
    src.connect(tone).connect(gain).connect(pan).connect(this.input[bus]);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      gain.connect(send).connect(this.echoIn);
    }
    if (o.loop) {
      src.loop = true;
      [src.loopStart, src.loopEnd] = o.loop;
    }

    let playing = true;
    const voice: Voice = {
      ended: null,
      get playing() { return playing; },
      move: (p) => {
        const s = place(this.ears, p);
        spotGain = s.gain;
        spotCut = s.cutoff;
        gainS.to(level * spotGain, 0.03);
        toneS.to(Math.min(cut, spotCut), 0.05);
        panS.to(s.pan, 0.03);
      },
      setGain: (g, s = 0.05) => { level = g; gainS.to(level * spotGain, s); },
      setRate: (r, s = 0.05) => rate.to(r, s),
      setCutoff: (hz, s = 0.05) => { cut = hz; toneS.to(Math.min(cut, spotCut), s); },
      setPan: (p, s = 0.05) => panS.to(p, s),
      stop: (fade = 0.03) => {
        if (!playing) return;
        gainS.to(0, fade / 4);
        src.stop(ctx.currentTime + fade + 0.02);
        finish();
      },
    };
    const finish = (): void => {
      if (!playing) return;
      playing = false;
      this.live.delete(voice);
      voice.ended?.();
    };
    src.onended = () => {
      finish();
      pan.disconnect();
    };
    src.start(when, o.offset ?? (o.loop ? o.loop[0] : 0));
    if (o.seconds !== undefined) {
      const end = when + o.seconds;
      gain.gain.setTargetAtTime(0, end, 0.004);
      src.stop(end + 0.04);
    }
    this.live.add(voice);
    if (this.live.size > MAX_ONE_SHOTS && !o.loop) this.stopOldest();
    return voice;
  }

  private loops = new WeakSet<Voice>();
  /** Loops are never cut off to make room. */
  protect(v: Voice): Voice {
    this.loops.add(v);
    return v;
  }
  private stopOldest(): void {
    for (const v of this.live) {
      if (!this.loops.has(v)) {
        v.stop(0.05);
        return;
      }
    }
  }

  private talking: { voice: Voice; priority: number } | null = null;

  /**
   * A rider talking. Only one line is heard at a time. A line with a higher priority cuts off
   * the one playing. Otherwise the new line is refused and this returns null.
   * Ducks the music and effects for as long as the line really lasts.
   */
  playVoice(buffer: AudioBuffer, o: PlayOptions & { priority?: number } = {}): Voice | null {
    if (!this.awake) return null;
    const priority = o.priority ?? 0;
    if (!voiceWins(priority, this.talking?.priority)) return null;
    this.talking?.voice.stop(0.05);
    const near = o.at ? place(this.ears, o.at).gain : 1;
    // A far away shout should not pull the whole mix down.
    const unduck = near > 0.3 ? this.duck(DUCKS.voice, buffer.duration / (o.rate ?? 1) + (o.delay ?? 0)) : null;
    const inner = this.protect(this.play(buffer, 'voice', o));
    const mine = { voice: inner, priority };
    this.talking = mine;
    const done = (): void => {
      unduck?.();
      if (this.talking === mine) this.talking = null;
    };
    // Keep our own clean up running even when the caller sets its ended callback.
    let theirs: (() => void) | null = null;
    Object.defineProperty(inner, 'ended', { get: () => () => { done(); theirs?.(); }, set: (f: (() => void) | null) => { theirs = f; } });
    return inner;
  }
}

/** May a new line start over the one playing? Equal priority waits its turn. */
export const voiceWins = (next: number, current: number | undefined): boolean => current === undefined || next > current;

/** A short set of soft reflections, built from noise, so there is no file to load. */
function mountainEcho(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 1.7);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  let seed = 12345;
  const r = (): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x3fffffff - 1;
  };
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    // Distinct slaps from far slopes, each duller than the last, over a faint wash.
    const slaps = c === 0 ? [[0.19, 0.9], [0.47, 0.5], [0.88, 0.22]] : [[0.23, 0.8], [0.41, 0.55], [0.97, 0.2]];
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      let e = t > 0.05 ? 0.1 * Math.exp(-3.2 * t) : 0;
      for (const [at, g] of slaps) if (t > at) e += g * Math.exp(-(t - at) * 34);
      const k = 0.34 * Math.exp(-1.7 * t) + 0.03;
      lp += (r() * e - lp) * k;
      lp2 += (lp - lp2) * k;
      d[i] = lp2 * Math.min(1, (n - i) / 2000);
    }
  }
  return b;
}
