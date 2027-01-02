// Riders talking. RaceTalk watches the game and decides who speaks. RiderVoices picks the line.
//
//   const talk = new RaceTalk(audio.mixer);
//   talk.gate(race);                    // whenever a new race stands in the gate
//   talk.race(race);                    // after every race.step, and after race.settle
//   talk.load(['vadim', 'joe']);        // riders who turn up outside a race
//   talk.ride(me, them, fight);         // after every step of a free ride, them and fight are optional
//   talk.frame();                       // every frame, before audio.frame
//
// Nobody has to call RiderVoices.say, but anything special can: talk.voices.say('vadim', 'win').
// Only one line is heard at a time. The mixer enforces that, and the priorities here decide who wins.

import recorded from '../../assets/voice/lines/manifest.json';
import type { Race } from '../race/race';
import type { Fight } from '../sim/fight';
import type { Rider } from '../sim/rider';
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
  private loads = new Map<string, Promise<void>>();
  private ready = new Set<string>();
  private decks = new Map<string, Deck<Line>>();
  private spoke = new Map<string, { until: number; priority: number }>();

  constructor(
    private readonly out: VoiceOutput,
    private readonly manifest: VoiceManifest,
    private readonly urls: Record<string, string>,
    private readonly random: () => number = Math.random,
  ) {}

  /** Fetch the lines of these riders, once each. A missing or broken file costs that one line, never the race. */
  async load(riders: readonly string[]): Promise<void> {
    await Promise.all(riders.map((r) => {
      let p = this.loads.get(r);
      if (!p) this.loads.set(r, p = this.fetchRider(r));
      return p;
    }));
  }

  private async fetchRider(rider: string): Promise<void> {
    await Promise.all(Object.values(this.manifest[rider] ?? {}).flat().map(async ({ file }) => {
      try {
        const res = await fetch(this.urls[file]);
        if (!res.ok) throw new Error(`status ${res.status}`);
        this.clips.set(file, await this.out.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch (e) {
        console.warn(`Voice line ${file} did not load`, e);
      }
    }));
    this.ready.add(rider);
  }

  /** Does this rider have anything to say here? False until their lines have loaded. */
  has(rider: string, event: VoiceEvent): boolean {
    return this.deck(rider, event) !== undefined;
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
    if (!this.ready.has(rider)) return undefined;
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

/** The clips that ship. Second takes, which end in b, are only for the listening page. */
const shipped = import.meta.glob<string>(['../../assets/voice/lines/*.ogg', '!../../assets/voice/lines/*-b.ogg'], { eager: true, query: '?url', import: 'default' });
const shippedUrls = (): Record<string, string> =>
  Object.fromEntries(Object.entries(shipped).map(([path, url]) => [path.split('/').pop()!.replace('.ogg', ''), url]));

/** Someone who can talk: their id in the cast and their rider in the simulation. */
export interface Speaker { id: string; sim: Rider }

export const TALK = {
  earshot: 30, // meters from the player. A rider farther away keeps quiet, so the line is not wasted
  goodTrick: 700, // points that are worth bragging about, about one flip or a big spin
  pass: 0.6, // how often a pass gets a comment
  trick: 0.5,
  rivalTrick: 0.25,
  hit: 0.7,
  rivalCrash: 0.6,
};

/** Listens to the race, the rides and the fights, and gives the right rider the line. */
export class RaceTalk {
  readonly voices: RiderVoices;
  private place = 0;
  private told = new WeakSet<Race>(); // races whose result the player has already talked about
  private moving: { voice: Voice; sim: Rider } | null = null;

  constructor(out: VoiceOutput, voices?: RiderVoices, private readonly random: () => number = Math.random) {
    this.voices = voices ?? new RiderVoices(out, recorded, shippedUrls(), random);
  }

  load(riders: readonly string[]): void {
    void this.voices.load(riders);
  }

  /** A new field stands in the gate. Fetches their lines. */
  gate(race: Race): void {
    this.place = 0;
    this.load(race.racers.map((r) => r.member.id));
  }

  /** After every step of a race. */
  race(race: Race): void {
    const p = race.player;
    if (!p) return;
    const who = (i: number): Speaker => ({ id: race.racers[i].member.id, sim: race.racers[i].sim });
    const me = who(p.index);
    for (const e of race.events) {
      // One rider in the gate gets a word in as the countdown starts.
      if (e.type === 'count' && e.left === 3) this.oneOf(race.racers.map((r) => who(r.index)), 'gate', me);
      else if (e.type === 'down') this.say(who(e.who), 'knockout', me);
      else if (e.type === 'pass' && race.setup.mode === 'race' && this.place) {
        const gained = e.place < this.place;
        // standings starts at first place, so this is who is now just behind, or just ahead.
        const other = race.standings[gained ? e.place : e.place - 2];
        if (other && this.random() < TALK.pass) this.passing(gained ? me : who(other.index), gained ? who(other.index) : me, me);
      } else if (e.type === 'finish' && e.who === p.index && race.setup.mode === 'race') this.result(race, e.place, me);
      else if (e.type === 'done') this.result(race, p.place, me);
    }
    this.place = p.place;
    for (const r of race.racers) this.rideEvents(who(r.index), me);
  }

  /** After every step outside a race. */
  ride(me: Speaker, them?: Speaker, fight?: Fight): void {
    if (them && fight) this.fight(fight, [me, them], me);
    this.rideEvents(me, me);
    if (them) this.rideEvents(them, me);
  }

  /** What a fight step has to say. In a race, call this before race(), so a knockout beats the crash it causes. */
  fight(f: Fight, sides: readonly [Speaker, Speaker], me: Speaker): void {
    for (const e of f.events) {
      if (e === 'grab') this.say(sides[f.attacker], 'fight', me);
      else if (e === 'knockdown') this.say(sides[f.loser], 'knockout', me);
      // The third hit comes with the knockdown, which has its own line.
      else if (e === 'hit' && !f.events.includes('knockdown')) this.say(sides[f.attacker === 0 ? 1 : 0], 'hit', me, TALK.hit);
    }
  }

  /** Every frame: a line travels with the rider who says it. */
  frame(): void {
    if (!this.moving) return;
    if (!this.moving.voice.playing) this.moving = null;
    else this.moving.voice.move(this.moving.sim.pos);
  }

  private rideEvents(s: Speaker, me: Speaker): void {
    const ev = s.sim.events;
    if (ev.length === 0 || s.sim.finished) return;
    const mine = s.sim === me.sim;
    if (ev.includes('crash') || ev.includes('fell')) this.say(s, 'crash', me, mine ? 1 : TALK.rivalCrash);
    else if (ev.includes('trick') && (s.sim.score.last?.points ?? 0) >= TALK.goodTrick) this.say(s, 'trick', me, mine ? TALK.trick : TALK.rivalTrick);
  }

  /** Either the one going by or the one left behind talks, whoever has something to say. */
  private passing(front: Speaker, back: Speaker, me: Speaker): void {
    const turns: [Speaker, VoiceEvent][] = [[front, 'passing'], [back, 'passed']];
    if (this.random() < 0.5) turns.reverse();
    for (const [s, event] of turns) if (this.say(s, event, me)) return;
  }

  private oneOf(all: Speaker[], event: VoiceEvent, me: Speaker): void {
    const able = all.filter((s) => this.voices.has(s.id, event) && this.near(s, me));
    if (able.length) this.say(able[Math.floor(this.random() * able.length)], event, me);
  }

  private result(race: Race, place: number, me: Speaker): void {
    if (this.told.has(race)) return;
    this.told.add(race);
    this.say(me, place === 1 ? 'win' : 'loss', me);
  }

  private near(s: Speaker, me: Speaker): boolean {
    const a = s.sim.pos;
    const b = me.sim.pos;
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= TALK.earshot;
  }

  /** The player is heard up close. Everyone else is heard from where they are. */
  private say(s: Speaker, event: VoiceEvent, me: Speaker, chance = 1): boolean {
    if (!this.near(s, me)) return false;
    const mine = s.sim === me.sim;
    const voice = this.voices.say(s.id, event, { at: mine ? undefined : s.sim.pos, chance });
    if (!voice) return false;
    this.moving = mine ? null : { voice, sim: s.sim };
    return true;
  }
}
