// Riders talking. The game says who and what happened, this picks a line.
//
//   const voices = new RiderVoices(audio.mixer, manifest, urls);
//   await voices.load(['vadim', 'mabel']);          // the riders in this race
//   voices.say('vadim', 'passing', { at });         // null if there is no line or someone more urgent is talking
//
// Only one line is heard at a time. The mixer enforces that, and the priorities here decide who wins.

import type { Point, Voice } from './mixer';

/** Everything a rider can speak up about. Higher numbers cut off lower ones. */
export const VOICE_EVENTS = {
  gate: 2, // waiting at the start
  passing: 1,
  passed: 1, // someone got by them
  trick: 1, // landed something good
  fight: 3, // starting one
  hit: 3, // taking a punch
  crash: 4,
  knockout: 5, // being knocked out
  win: 6,
  loss: 6,
} as const;
export type VoiceEvent = keyof typeof VOICE_EVENTS;

/** One recorded line. `file` is a key into the address table given to RiderVoices. */
export interface Line { file: string; text: string }
export type VoiceManifest = Record<string, Partial<Record<VoiceEvent, Line[]>>>;

export interface SayOptions {
  at?: Point; // leave out for a line with no place in the world
  gain?: number;
  echo?: number;
  /** 0 to 1. Chatter such as passing should not happen every single time. */
  chance?: number;
}

/** The part of the mixer this needs, so tests can stand in for it. */
export interface VoiceOutput {
  readonly ctx: Pick<BaseAudioContext, 'decodeAudioData' | 'currentTime'>;
  playVoice(buffer: AudioBuffer, o?: { at?: Point; gain?: number; echo?: number; priority?: number }): Voice | null;
}

/**
 * Deals lines like a shuffled deck: every take is heard once before any comes back,
 * and a new deck never opens with the line that closed the last one.
 */
export class Deck<T> {
  private left: T[] = [];
  private last: T | undefined;
  constructor(private readonly all: readonly T[], private readonly random: () => number = Math.random) {}

  /** The next item, without using it up. */
  peek(): T | undefined {
    if (this.left.length === 0) {
      this.left = [...this.all];
      for (let i = this.left.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.left[i], this.left[j]] = [this.left[j], this.left[i]];
      }
      const end = this.left.length - 1;
      if (end > 0 && this.left[end] === this.last) [this.left[0], this.left[end]] = [this.left[end], this.left[0]];
    }
    return this.left[this.left.length - 1];
  }

  /** Use up the item peek showed. */
  take(): void {
    this.last = this.left.pop();
  }
}

/** Seconds one rider stays quiet after a line, unless something more urgent happens. */
const REST = 4;

export class RiderVoices {
  private clips = new Map<string, AudioBuffer>();
  private decks = new Map<string, Deck<Line>>();
  private spoke = new Map<string, { until: number; priority: number }>();

  constructor(
    private readonly out: VoiceOutput,
    private readonly manifest: VoiceManifest,
    private readonly urls: Record<string, string>,
    private readonly random: () => number = Math.random,
  ) {}

  /** Fetch the lines of these riders. A missing or broken file costs that one line, never the race. */
  async load(riders: readonly string[]): Promise<void> {
    const files = new Set<string>();
    for (const r of riders) for (const lines of Object.values(this.manifest[r] ?? {})) for (const l of lines) files.add(l.file);
    await Promise.all([...files].filter((f) => !this.clips.has(f)).map(async (f) => {
      try {
        const res = await fetch(this.urls[f]);
        if (!res.ok) throw new Error(`status ${res.status}`);
        this.clips.set(f, await this.out.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch (e) {
        console.warn(`Voice line ${f} did not load`, e);
      }
    }));
  }

  say(rider: string, event: VoiceEvent, o: SayOptions = {}): Voice | null {
    const priority = VOICE_EVENTS[event];
    const now = this.out.ctx.currentTime;
    const rest = this.spoke.get(rider);
    if (rest && now < rest.until && priority <= rest.priority) return null;
    if (o.chance !== undefined && this.random() >= o.chance) return null;

    const deck = this.deck(rider, event);
    const line = deck?.peek();
    const clip = line && this.clips.get(line.file);
    if (!deck || !clip) return null;

    const voice = this.out.playVoice(clip, { at: o.at, gain: o.gain, echo: o.echo ?? (o.at ? 0.2 : 0.1), priority });
    // A refused line stays on top of the deck, so nobody misses a take they never heard.
    if (!voice) return null;
    deck.take();
    this.spoke.set(rider, { until: now + clip.duration + REST, priority });
    return voice;
  }

  /** Only lines that really loaded go in the deck, so it is made on first use, after load. */
  private deck(rider: string, event: VoiceEvent): Deck<Line> | undefined {
    const key = `${rider}/${event}`;
    let d = this.decks.get(key);
    if (!d) {
      const lines = (this.manifest[rider]?.[event] ?? []).filter((l) => this.clips.has(l.file));
      if (lines.length === 0) return undefined;
      d = new Deck(lines, this.random);
      this.decks.set(key, d);
    }
    return d;
  }
}
