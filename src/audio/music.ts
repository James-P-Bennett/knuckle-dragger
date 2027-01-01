// The music player. A track is a set of layers on one tempo, all running at once from the same
// instant. Good riding opens more layers, always on a bar line. A crash drops back to the first.

import type { Mixer } from './mixer';

export interface MusicLayer { buffer: AudioBuffer; from: number; gain?: number } // from: intensity 0 to 1 that opens it
export interface Track { bpm: number; beatsPerBar: number; layers: MusicLayer[] } // every buffer a whole number of bars

export interface MusicMood { speed: number; combo: number; air: number; fog: number } // speed, combo, fog 0 to 1. air in seconds

const RISE = 1 / 9; // intensity gained a second at most, so a good run builds
const FALL = 1 / 5;

/** Where intensity is heading. */
export const moodTarget = (m: Pick<MusicMood, 'speed' | 'combo'>): number =>
  Math.max(0, Math.min(1, 0.6 * m.speed + 0.55 * m.combo));
export const moveToward = (now: number, target: number, dt: number): number =>
  target > now ? Math.min(target, now + RISE * dt) : Math.max(target, now - FALL * dt);
/** Time of the first bar line after `after`. */
export function nextBar(start: number, barSeconds: number, after: number): number {
  return start + Math.max(0, Math.ceil((after - start) / barSeconds - 1e-6)) * barSeconds;
}

interface Playing { track: Track; start: number; out: GainNode; parts: { src: AudioBufferSourceNode; gain: GainNode; open: boolean }[] }

export class MusicPlayer {
  private current: Playing | null = null;
  private level = 0;
  constructor(private mixer: Mixer) {}

  get intensity(): number { return this.level; }
  /** Beats since the track began, for anything that should move in time with it. */
  get beat(): number {
    const c = this.current;
    return c ? Math.max(0, ((this.mixer.ctx.currentTime - c.start) * c.track.bpm) / 60) : 0;
  }

  /** Start a track. If one is playing, the new one comes in on its next bar line. */
  play(track: Track, fade = 0.4): void {
    const ctx = this.mixer.ctx;
    const old = this.current;
    const soon = ctx.currentTime + 0.08;
    const start = old ? nextBar(old.start, this.bar(old.track), soon) : soon;
    if (old) this.end(old, start, fade);
    const out = ctx.createGain();
    out.connect(this.mixer.bus('music'));
    const parts = track.layers.map((l) => {
      const src = ctx.createBufferSource();
      src.buffer = l.buffer;
      src.loop = true;
      const gain = ctx.createGain();
      const open = l.from <= this.level;
      gain.gain.value = open ? l.gain ?? 1 : 0;
      src.connect(gain).connect(out);
      src.start(start);
      return { src, gain, open };
    });
    this.current = { track, start, out, parts };
  }

  private bar(t: Track): number { return (t.beatsPerBar * 60) / t.bpm; }

  private end(p: Playing, at: number, fade: number): void {
    p.out.gain.setTargetAtTime(0, at, fade / 4);
    for (const q of p.parts) q.src.stop(at + fade + 0.05);
    p.parts[0].src.onended = () => p.out.disconnect();
  }

  stop(fade = 1): void {
    if (this.current) this.end(this.current, this.mixer.ctx.currentTime, fade);
    this.current = null;
    this.level = 0;
  }

  /** Call every frame during a run. Leave it out in menus to hold the layers still. */
  update(m: MusicMood, dt: number): void {
    this.level = moveToward(this.level, moodTarget(m), dt);
    this.openLayers(false);
    // Long air thins the music out, and fog closes it down.
    const air = Math.max(0, Math.min(1, (m.air - 0.5) / 1.2));
    const hz = 20000 * Math.pow(0.07, air) * Math.pow(0.12, m.fog);
    this.mixer.setMusicTone(Math.max(500, hz), m.air > 0 ? 0.25 : 0.05);
  }

  /** Set intensity directly, for menus and cutscenes. */
  setIntensity(v: number): void {
    this.level = Math.max(0, Math.min(1, v));
    this.openLayers(false);
  }

  /** The bottom falls out. Back to the first layer, at once. */
  crash(): void {
    this.level = 0;
    this.openLayers(true);
  }

  private openLayers(now: boolean): void {
    const c = this.current;
    if (!c) return;
    const t = this.mixer.ctx.currentTime;
    c.parts.forEach((p, i) => {
      const l = c.track.layers[i];
      // A layer needs a little less to stay than it took to arrive, so it never flickers.
      const open = this.level >= l.from - (p.open && !now ? 0.08 : 0);
      if (open === p.open) return;
      p.open = open;
      const at = now ? t : nextBar(c.start, this.bar(c.track), t + 0.02);
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setTargetAtTime(open ? l.gain ?? 1 : 0, at, now ? 0.03 : 0.012);
    });
  }
}
