// Loads the sound files and hands them out. Picks a fresh take each time a sound repeats.

/// <reference types="vite/client" />
import { BANK, SoundName } from './bank.gen';
import type { Bus, Mixer, PlayOptions, Voice } from './mixer';

export type { SoundName } from './bank.gen';

export const URLS = import.meta.glob<string>('/assets/sfx/*.ogg', { query: '?url', import: 'default', eager: true });

export const SOUND_NAMES = Object.keys(BANK) as SoundName[];

/**
 * The only sounds the game plays: the ones Hazmad approved. Everything else stays silent until
 * a new version passes. Events still fire as normal, so no caller has to change.
 */
const APPROVED: ReadonlySet<SoundName> = new Set<SoundName>([
  'ui-move', 'ui-pick', 'ui-back', 'ui-no', 'ui-tab', 'ui-start', 'unlock', 'spin', 'super', 'bleep',
]);
export const isApproved = (name: SoundName): boolean => APPROVED.has(name);

interface Entry { gains: number[]; loop?: [number, number] }
const entry = (n: SoundName): Entry => BANK[n];

export function filesOf(name: SoundName): string[] {
  const e = entry(name);
  if (e.loop) return [`/assets/sfx/${name}.ogg`];
  return e.gains.map((_, i) => `/assets/sfx/${name}-${i + 1}.ogg`);
}

/** Next take to use: random, never the one just heard. */
export function pickTake(count: number, last: number, random: number): number {
  if (count < 2) return 0;
  if (last < 0) return Math.floor(random * count) % count;
  const k = Math.floor(random * (count - 1)) % (count - 1);
  return k >= last ? k + 1 : k;
}

export class Bank {
  private buffers = new Map<SoundName, AudioBuffer[]>();
  private last = new Map<SoundName, number>();
  private loading: Promise<void> | null = null;
  failed: string[] = [];

  /** everything: also load and play the sounds that are not approved. Only for the demo pages. */
  constructor(private everything = false) {}

  /** Fetch and decode everything. Works before the first key press. Safe to call twice. */
  load(): Promise<void> {
    this.loading ??= this.loadAll();
    return this.loading;
  }

  private async loadAll(): Promise<void> {
    const decoder = new OfflineAudioContext(1, 1, 48000);
    await Promise.all(SOUND_NAMES.filter((n) => this.everything || isApproved(n)).map(async (name) => {
      const takes = await Promise.all(filesOf(name).map(async (f) => {
        try {
          const res = await fetch(URLS[f]);
          if (!res.ok) throw new Error(String(res.status));
          return await decoder.decodeAudioData(await res.arrayBuffer());
        } catch {
          // A missing sound must never stop the game.
          this.failed.push(f);
          return null;
        }
      }));
      const good = takes.filter((t) => t !== null);
      if (good.length === takes.length) this.buffers.set(name, good);
    }));
  }

  has(name: SoundName): boolean {
    return this.buffers.has(name);
  }

  /** Play a sound by name. Returns null if it has not loaded yet. */
  play(mixer: Mixer, name: SoundName, bus: Bus, o: PlayOptions = {}): Voice | null {
    const takes = this.buffers.get(name);
    if (!takes) return null;
    const e = entry(name);
    if (!e.loop && !mixer.awake) return null;
    const i = pickTake(takes.length, this.last.get(name) ?? -1, Math.random());
    this.last.set(name, i);
    const gain = (o.gain ?? 1) * e.gains[i];
    if (!e.loop) return mixer.play(takes[i], bus, { ...o, gain });
    // Start loops at a random point, so two copies never line up.
    const [a, b] = e.loop;
    const v = mixer.play(takes[i], bus, { ...o, gain, loop: e.loop, offset: a + Math.random() * (b - a) });
    const set = v.setGain;
    v.setGain = (g, s) => set(g * e.gains[i], s);
    return mixer.protect(v);
  }
}
