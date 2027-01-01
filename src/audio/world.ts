// The mountain itself: wind in the trees, a lift far away, the crowd, and fog that swallows it all.

import type { Bank, SoundName } from './bank';
import type { Mixer, Point, Voice } from './mixer';

export interface WorldState {
  trees: number; // 0 open slope to 1 deep in the forest
  fog: number; // 0 clear to 1 fully inside
  crowd: number; // 0 nobody to 1 right beside them
  flags: number; // 0 to 1, near gates and banners
  lift: Point | null; // nearest lift tower, if there is one
}
export const QUIET_WORLD: WorldState = { trees: 0.3, fog: 0, crowd: 0, flags: 0, lift: null };

type Bed = Extract<SoundName, 'trees' | 'lift' | 'fog' | 'flags' | 'crowd-murmur'>;

/** Level of each bed. Kept apart from the audio code so it can be tested. */
export function worldMix(s: WorldState): Record<Bed, number> {
  const clear = 1 - 0.8 * s.fog;
  return {
    trees: (0.25 + 0.75 * s.trees) * clear,
    lift: s.lift ? 1 - 0.5 * s.fog : 0,
    fog: s.fog,
    flags: s.flags * clear,
    'crowd-murmur': s.crowd * clear,
  };
}
/** How dull the far world gets in fog, in hertz. */
export const fogTone = (fog: number): number => 20000 * Math.pow(0.045, fog);

export class WorldSound {
  private beds = new Map<Bed, Voice[]>();
  constructor(private mixer: Mixer, private bank: Bank) {}

  update(s: WorldState, dt: number): void {
    const mix = worldMix(s);
    for (const name of Object.keys(mix) as Bed[]) {
      const gain = mix[name];
      let bed = this.beds.get(name);
      if (gain < 0.002 && !bed) continue;
      if (!bed) {
        bed = this.open(name, s.lift ?? undefined);
        if (!bed) continue;
        this.beds.set(name, bed);
      }
      for (const v of bed) v.setGain(gain, 0.4);
      if (name === 'lift' && s.lift) for (const v of bed) v.move(s.lift);
    }
    this.mixer.setWorldTone(fogTone(s.fog), 0.4);

    // Things that happen now and then. Each number is how many a second.
    const clear = 1 - s.fog;
    const now = (rate: number): boolean => Math.random() < rate * dt;
    const pan = (): number => Math.random() * 1.6 - 0.8;
    const rate = (): number => 0.9 + Math.random() * 0.2;
    const say = (n: SoundName, gain: number, at?: Point): void => {
      this.bank.play(this.mixer, n, 'world', { gain, rate: rate(), pan: pan(), at });
    };
    if (now(0.14 * (0.4 + 0.6 * s.trees) * clear)) say('gust', 0.5 + 0.5 * Math.random());
    if (now(0.035 * clear * (1 - s.crowd))) say('raven', 0.4 + 0.6 * Math.random());
    if (s.lift && now(0.16)) say('lift-clank', 1, s.lift);
    if (s.crowd > 0.25 && now(0.22 * s.crowd)) say('cowbell', 0.5 * s.crowd);
  }

  private open(name: Bed, at?: Point): Voice[] | undefined {
    // The lift is one point in the world. The rest surround you, one copy on each side.
    const spots = name === 'lift' ? [{ at }] : [{ pan: -0.85 }, { pan: 0.85, rate: 0.95 }];
    const made = spots.map((o) => this.bank.play(this.mixer, name, 'world', { ...o, gain: 0 }));
    return made.every((v) => v !== null) ? made : undefined;
  }

  stop(fade = 0.5): void {
    for (const bed of this.beds.values()) for (const v of bed) v.stop(fade);
    this.beds.clear();
    this.mixer.setWorldTone(20000);
  }
}
