// The one thing the rest of the game talks to for sound.
//
//   const audio = new GameAudio();
//   audio.start();                      // once, at load. Sound begins at the first key press.
//   audio.frame(dt, listener);          // every frame
//   audio.player.update(state, dt);     // every frame, state from rideStateOf()

import { Bank } from './bank';
import { Listener, Mixer } from './mixer';
import { RideSound } from './ride';

export * from './mixer';
export * from './ride-mix';
export { rideStateOf } from './from-rider';
export { RideSound } from './ride';
export type { SoundName } from './bank';

export class GameAudio {
  readonly mixer: Mixer;
  readonly bank: Bank;
  readonly player: RideSound;
  private unlocked = false;

  constructor(readonly ctx: BaseAudioContext = new AudioContext({ latencyHint: 'interactive' }), bank = new Bank()) {
    this.mixer = new Mixer(ctx);
    this.bank = bank;
    this.player = new RideSound(this.mixer, this.bank, true);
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
}
