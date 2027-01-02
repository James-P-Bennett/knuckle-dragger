// Who gets which item, whom it may be aimed at, and when a rider is left in peace.

import type { ItemKind } from '../sim/items';
import type { Rider } from '../sim/rider';
import { TERRAIN } from '../sim/terrain';

export type Band = 'leader' | 'pack' | 'back';

/** Meant to be read as percent, but only the sizes against each other count, so an item can be left out. */
export const ODDS: Record<Band, Record<ItemKind, number>> = {
  leader: { wax: 5, snowball: 0, airbag: 25, rope: 0 },
  pack: { wax: 20, snowball: 25, airbag: 12, rope: 18 },
  back: { wax: 40, snowball: 10, airbag: 5, rope: 25 },
};

export const LOOT = {
  back: 4, // seconds behind the leader from which the odds turn to speed
  flip: 0.8, // seconds the tag flips through drawings before the item can be used
  mercy: 2, // seconds after a hit in which nothing else hits
  brink: 1.5, // seconds before a crevasse in which nobody is hit, since a slow rider falls in
  spare: 12, // seconds between two items rivals aim at the player
};

/** By seconds and not by place, so eighth in a tight pack is still in the pack. */
export const bandOf = (place: number, gap: number): Band => (place === 1 ? 'leader' : gap > LOOT.back ? 'back' : 'pack');

/** roll is a number from 0 up to 1. */
export function drawItem(band: Band, roll: number): ItemKind {
  const list = Object.entries(ODDS[band]) as [ItemKind, number][];
  let left = roll * list.reduce((n, [, w]) => n + w, 0);
  for (const [kind, w] of list) if ((left -= w) < 0) return kind;
  return 'wax';
}

let gaps: { from: number; to: number }[] = [];
let gapsOf: unknown = null;

/** Meters down the hill to the next crevasse, 0 beside one. */
export function toGap(z: number): number {
  if (gapsOf !== TERRAIN) {
    gapsOf = TERRAIN;
    gaps = (TERRAIN.course.gaps ?? []).map((g) => ({ from: Math.min(...g.path.map((p) => p.z - p.width / 2)), to: Math.max(...g.path.map((p) => p.z + p.width / 2)) }));
  }
  return gaps.reduce((n, g) => (g.to > z ? Math.min(n, Math.max(0, g.from - z)) : n), Infinity);
}

/** The nearest rider ahead an item can be aimed at, or null. */
export function aimAhead(riders: readonly Rider[], who: number, range: number, near: number, fits: (i: number) => boolean): number | null {
  const me = riders[who];
  let best: number | null = null;
  let least = range;
  riders.forEach((r, i) => {
    const dz = r.pos.z - me.pos.z;
    const d = Math.hypot(r.pos.x - me.pos.x, dz);
    // Ahead means ahead: nobody throws square to the side.
    if (i === who || d > least || d < near || dz < d * 0.5 || !fits(i)) return;
    least = d;
    best = i;
  });
  return best;
}
