// The one thing the rest of the game talks to for sound.
//
//   const audio = new GameAudio();
//   audio.start();                      // once, at load. Sound begins at the first key press.
//   audio.frame(dt, listener);          // every frame
//   audio.player.update(state, dt);     // every frame, state from rideStateOf()
//   audio.world.update(place, dt);      // every frame: trees, fog, crowd, lift
//   audio.riderEvents(rider, 'board');  // every simulation step: everything in RiderEvent
//   audio.event('punch', { at });       // anything else that happens. The list is in events.ts
//   audio.mixer.playVoice(clip, { at, priority }) // a rider talking, null if someone more urgent is

import { Bank } from './bank';
import { EventName, EventOptions, EventSounds } from './events';
import { railOf } from './from-rider';
import { soundsFor } from './rider-sounds';
import { Listener, Mixer, Point, Voice } from './mixer';
import { MusicPlayer } from './music';
import { RideSound } from './ride';
import type { Rail, Ride, Surface } from './ride-mix';
import { WorldSound, WorldState } from './world';
import type { Rider } from '../sim/rider';

export * from './mixer';
export * from './ride-mix';
export { rideStateOf } from './from-rider';
export { RideSound } from './ride';
export { EVENTS, EVENT_NAMES, type EventName, type EventOptions } from './events';
export { QUIET_WORLD, type WorldState } from './world';
export { MusicPlayer, type MusicMood, type Track } from './music';
export type { SoundName } from './bank';

export class GameAudio {
  readonly mixer: Mixer;
  readonly bank: Bank;
  readonly player: RideSound;
  readonly music: MusicPlayer;
  private events: EventSounds;
  private mountain: WorldSound;
  private unlocked = false;

  constructor(readonly ctx: BaseAudioContext = new AudioContext({ latencyHint: 'interactive' }), bank = new Bank()) {
    this.mixer = new Mixer(ctx);
    this.bank = bank;
    this.player = new RideSound(this.mixer, this.bank, true);
    this.music = new MusicPlayer(this.mixer);
    this.events = new EventSounds(this.mixer, this.bank);
    this.mountain = new WorldSound(this.mixer, this.bank);
  }

  /** Load the sounds and wait for the first key press or click, which browsers require. */
  start(target: Window = window): Promise<void> {
    const ctx = this.ctx;
    if (ctx instanceof AudioContext) {
      const wake = (): void => {
        this.unlocked = true;
        if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
      };
      // Kept for the whole game, because phones can pause the sound again at any time.
      for (const e of ['keydown', 'pointerup', 'touchend']) target.addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!this.unlocked) return;
        void (document.hidden ? ctx.suspend() : ctx.resume());
      });
    }
    return this.bank.load();
  }

  /** A rival's riding sound. Call update with its position every frame, and stop when it leaves. */
  rival(): RideSound {
    return new RideSound(this.mixer, this.bank, false);
  }

  frame(_dt: number, ears?: Listener): void {
    if (ears) this.mixer.setListener(ears);
    this.mixer.update();
  }

  /** Something happened. Names and what they mean are in events.ts. */
  event(name: EventName, o?: EventOptions): void {
    this.events.play(name, o);
    if (name === 'crash' && !o?.at) this.music.crash();
  }

  /** Cover a word with the long broadcast tone. */
  bleep(seconds: number, o?: { at?: Point; delay?: number }): Voice | null {
    return this.events.bleep(seconds, o);
  }

  /**
   * Turn the simulation's own events into sound. Call after every step. Give `at` for a rival:
   * then only what a bystander could hear is played, never the score sounds.
   * `podium` picks the finish flourish once races have places.
   */
  riderEvents(r: Rider, ride: Ride, at?: Point, surface: Surface = 'packed', podium = true): void {
    if (r.events.length === 0) return;
    if (r.rail) this.rails.set(r, railOf(r) ?? 'metal');
    const rail = this.rails.get(r) ?? 'metal';
    for (const c of soundsFor(r, podium)) {
      if (at && c.scoring) continue;
      this.event(c.name, { ride, at, surface, rail, power: c.power, step: c.step });
    }
  }
  /** The last rail each rider touched, since leaving it clears it from the rider. */
  private rails = new WeakMap<Rider, Rail>();

  readonly world = {
    update: (s: WorldState, dt: number): void => {
      this.player.hush = s.fog;
      this.mountain.update(s, dt);
    },
    stop: (fade?: number): void => this.mountain.stop(fade),
  };
}
