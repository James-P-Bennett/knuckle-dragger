// Renders scripted rides through the real audio code into a buffer, faster than real time.
// The automated check measures these, since nobody can listen for it.

import { Bank } from './audio/bank';
import { testTrack } from './sound-placeholder';
import { EVENT_NAMES, EventName, GameAudio, QUIET_WORLD, RideState, STILL, type Ride, type Surface } from './audio';

const only = (s: Surface): Record<Surface, number> => ({ packed: 0, powder: 0, ice: 0, [s]: 1 });
type Script = { seconds: number; run(a: GameAudio, t: number, dt: number): void };

const hold = (s: Partial<RideState>): Script => ({ seconds: 4, run: (a, _t, dt) => a.player.update({ ...STILL, ...s }, dt) });

export const SCRIPTS: Record<string, Script> = {};
for (const s of ['packed', 'powder', 'ice'] as const) {
  for (const r of ['board', 'skis'] as const satisfies Ride[]) {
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

/** Run something once when the clock passes a time. */
const cues = (list: [number, (a: GameAudio) => void][]) => (a: GameAudio, t: number, dt: number): void => {
  for (const [at, f] of list) if (at >= t && at < t + dt) f(a);
};
for (const n of EVENT_NAMES) SCRIPTS[`event-${n}`] = { seconds: 4, run: cues([[0.1, (a) => a.event(n, { power: 0.7, step: 3 })]]) };
for (const p of [0, 0.5, 1]) SCRIPTS[`land-power-${p}`] = { seconds: 2.5, run: cues([[0.1, (a) => a.event('land', { power: p })]]) };
SCRIPTS.bleep = { seconds: 2, run: cues([[0.1, (a) => a.bleep(0.9)]]) };

const beds: [string, Parameters<GameAudio['world']['update']>[0]][] = [
  ['trees', { ...QUIET_WORLD, trees: 1 }], ['crowd', { ...QUIET_WORLD, crowd: 1, flags: 1 }],
  ['lift', { ...QUIET_WORLD, lift: { x: 12, y: 8, z: 10 } }], ['fog', { ...QUIET_WORLD, trees: 1, fog: 1 }],
];
for (const [n, s] of beds) SCRIPTS[`world-${n}`] = { seconds: 8, run: (a, _t, dt) => a.world.update(s, dt) };

/** A whole race in a minute: gate, tree section, rail, fight, items, fog, big air, finish. */
const say = (n: EventName, power = 0.6, x?: number) => (a: GameAudio): void => a.event(n, { power, at: x === undefined ? undefined : { x, y: 0, z: 5 } });
const raceCues = cues([
  [0.5, say('count')], [1.5, say('count')], [2.5, say('count')], [3.5, say('go')], [3.6, say('cheer', 0.8)],
  [11, say('passby', 1, -4)], [11.6, say('passby', 1, 4)], [12.4, say('passby', 0.7, -5)], [13, say('checkpoint')],
  [16, say('jump', 0.7)], [16.7, say('grab')], [17.6, say('land', 0.45)], [17.7, say('trick')],
  [20, say('jump', 0.4)], [20.4, say('rail')], [21.5, say('swap')], [22.5, say('railEnd')], [22.6, say('land', 0.1)], [22.8, (a) => a.event('trick', { step: 2 })], [23.5, say('bank')],
  [25, say('grabRider')], [25.5, say('windup')], [25.8, say('block')], [26.3, say('windup')], [26.6, say('punch', 0.8)], [27.3, say('knockout')], [27.5, say('ooh', 0.8)],
  [30, say('itemBox')], [31.5, say('rocketWax')], [34, say('snowball')], [34.5, say('snowballHit', 0.6, 9)],
  [44, say('meterFull')], [46, say('jump', 1)], [46.3, say('super')], [49, say('land', 1)], [49, say('perfect')], [49.2, say('cheer', 1)],
  [52, say('crash', 0.8)], [52.2, say('gasp')], [57, say('finish')], [57.2, say('cheer', 1)],
]);
SCRIPTS.race = {
  seconds: 61,
  run(a, t, dt) {
    if (t === 0) a.music.play(testTrack());
    raceCues(a, t, dt);
    const go = Math.max(0, t - 3.5);
    let speed = Math.min(30, go * 4) + (t > 31.5 && t < 35 ? 9 : 0);
    if (t > 52) speed = t < 54 ? 8 * (54 - t) / 2 : Math.min(16, (t - 54) * 5);
    const airStart = [[16, 17.6], [46, 49]].find(([p, q]) => t >= p && t < q)?.[0];
    const airTime = airStart === undefined ? 0 : t - airStart + 0.001;
    const fog = Math.max(0, Math.min(1, t < 40 ? (t - 36) / 2 : (44 - t) / 2));
    const rail = t >= 20.4 && t < 22.5 ? 'metal' : null;
    a.player.update({
      ...STILL, speed, rail, airTime, grounded: airTime === 0, turned: airTime * 6, chopper: t > 46.6 && t < 48.4, down: t > 52 && t < 54,
      edge: airTime || rail ? 0 : Math.sin(go * 1.3) * 0.9, tuck: t > 31.5 && t < 35,
      surface: t > 36 && t < 44 ? only('powder') : only('packed'),
    }, dt);
    const ends = Math.max(0, 1 - go / 6, (t - 48) / 6);
    a.world.update({ trees: t > 9 && t < 15 ? 1 : 0.3, fog, crowd: Math.min(1, ends), flags: Math.min(1, ends), lift: t > 26 && t < 36 ? { x: 25, y: 8, z: 300 - t * 10 } : null }, dt);
    a.music.update({ speed: speed / 36, combo: t > 17 && t < 24 ? 0.5 : t > 44 && t < 52 ? 1 : 0, air: airTime, fog }, dt);
  },
};

// Seven rivals strung out down the hill, all carving, to check the load and the balance.
SCRIPTS.pack = (() => {
  let rivals: ReturnType<GameAudio['rival']>[] = [];
  return {
    seconds: 8,
    run(a, t, dt) {
      if (t === 0) rivals = Array.from({ length: 7 }, () => a.rival());
      a.player.update({ ...STILL, speed: 25, edge: Math.sin(t * 1.5) * 0.8 }, dt);
      rivals.forEach((r, i) => r.update(
        { ...STILL, speed: 24 + i * 0.5, edge: Math.sin(t * 1.3 + i), ride: i % 2 ? 'skis' : 'board' }, dt,
        { x: Math.sin(t * 0.7 + i * 2) * 14, y: 0, z: i * 9 - 12 + t },
      ));
    },
  } satisfies Script;
})();

const bank = new Bank(true);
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
