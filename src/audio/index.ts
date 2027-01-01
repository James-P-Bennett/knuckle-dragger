// The one thing the rest of the game talks to for sound.
//
//   const audio = new GameAudio();
//   audio.start();                      // once, at load. Sound begins at the first key press.
//   audio.frame(dt, listener);          // every frame
//   audio.player.update(state, dt);     // every frame, state from rideStateOf()
//   audio.world.update(place, dt);      // every frame: trees, fog, crowd, lift
//   audio.riderEvents(rider, 'board');  // every simulation step: jumps, landings, crashes
//   audio.event('punch', { at });       // anything else that happens. The list is in events.ts
//   audio.mixer.playVoice(clip, { at }) // a rider talking

import { Bank } from './bank';
import { EventName, EventOptions, EventSounds } from './events';
import { landPower } from './from-rider';
import { Listener, Mixer, Point, Voice } from './mixer';
import { MusicPlayer } from './music';
import { RideSound } from './ride';
import type { Ride, Surface } from './ride-mix';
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

  /** Turn the simulation's own events into sound. Call after every step. Give `at` for a rival. */
  riderEvents(r: Rider, ride: Ride, at?: Point, surface: Surface = 'packed'): void {
    const o = { ride, at, surface };
    for (const e of r.events) {
      if (e === 'jump') this.event('jump', { ...o, power: 0.7 });
      else if (e === 'land') this.event('land', { ...o, power: landPower(r.lastAir) });
      else if (e === 'crash') this.event('crash', { ...o, power: Math.min(1, 0.3 + Math.hypot(r.vel.x, r.vel.z) / 20) });
    }
  }

  readonly world = {
    update: (s: WorldState, dt: number): void => {
      this.player.hush = s.fog;
      this.mountain.update(s, dt);
    },
    stop: (fade?: number): void => this.mountain.stop(fade),
  };
}
