// Renders scripted rides through the real audio code into a buffer, faster than real time.
// The automated check measures these, since nobody can listen for it.

import { Bank } from './audio/bank';
import { GameAudio, RideState, STILL, type Ride, type Surface } from './audio';

const only = (s: Surface): Record<Surface, number> => ({ packed: 0, powder: 0, ice: 0, [s]: 1 });
type Script = { seconds: number; run(a: GameAudio, t: number, dt: number): void };

const hold = (s: Partial<RideState>): Script => ({ seconds: 4, run: (a, _t, dt) => a.player.update({ ...STILL, ...s }, dt) });

export const SCRIPTS: Record<string, Script> = {};
for (const s of ['packed', 'powder', 'ice'] as const) {
  for (const r of ['board', 'ski'] as const satisfies Ride[]) {
    for (const [k, v] of [['slow', 7], ['mid', 20], ['fast', 40]] as const) {
      SCRIPTS[`${s}-${r}-${k}`] = hold({ surface: only(s), ride: r, speed: v });
    }
    SCRIPTS[`${s}-${r}-carve`] = hold({ surface: only(s), ride: r, speed: 22, edge: 0.95 });
    SCRIPTS[`${s}-${r}-brake`] = hold({ surface: only(s), ride: r, speed: 22, brake: 1 });
  }
}
/** One ride that visits everything: speed up, carve both ways, brake, jump, land, ice, powder. */
SCRIPTS.tour = {
  seconds: 30,
  run(a, t, dt) {
    const speed = Math.min(36, t * 4.5) * (t > 14 && t < 16 ? 1 - (t - 14) * 0.2 : 1);
    const air = t > 18 && t < 20.6 ? t - 18 : 0;
    const surface = t < 21 ? only('packed') : t < 25 ? only('ice') : only('powder');
    const weave = (t > 8 && t < 14) || t > 21 ? Math.sin((t - 8) * 1.7) : 0;
    a.player.update({ ...STILL, speed, edge: air ? 0 : weave, brake: t > 14 && t < 16 ? 1 : 0, surface, grounded: !air, airTime: air, tuck: t < 6 }, dt);
  },
};

const bank = new Bank();
export async function renderRide(name: string): Promise<Float32Array[]> {
  const script = SCRIPTS[name];
  await bank.load();
  const ctx = new OfflineAudioContext(2, script.seconds * 48000, 48000);
  const audio = new GameAudio(ctx, bank);
  const dt = 1 / 50; // a whole number of audio blocks is not needed, the browser rounds to the next one
  for (let t = 0; t < script.seconds; t += dt) {
    void ctx.suspend(t).then(() => {
      script.run(audio, t, dt);
      audio.frame(dt);
      void ctx.resume();
    });
  }
  const out = await ctx.startRendering();
  return [out.getChannelData(0), out.getChannelData(1)];
}
