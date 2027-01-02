// Builds one long course out of sections. Each section is written in its own file with z starting at
// 0 and the center line starting at x 0, so it can be made, moved or shortened without touching the rest.

import type { Course, Key } from './format';

export interface Piece extends Partial<Omit<Course, 'id' | 'name' | 'length' | 'sections'>> {
  name: string;
  length: number;
  line: { z: number; x: number }[]; // from 0 to length, the next section carries on from the last x
  grade: Key[];
  halfWidth: Key[];
}

type Whole = Pick<Course, 'id' | 'name' | 'seed' | 'runout' | 'bankGain' | 'look' | 'tallTrees' | 'startSlots' | 'slotSpacing'>;

export function join(whole: Whole, pieces: Piece[]): Course {
  const out: Course = {
    ...whole,
    length: 0,
    line: [{ z: -240, x: 0 }],
    grade: [], halfWidth: [], forest: [], rollers: [], tilt: [], bank: [],
    kickers: [], stands: [], rocks: [], rails: [], fog: [], sections: [], fences: [], lifts: [],
    cliffs: [], gaps: [], decks: [], ice: [], walls: [], pennants: [], edges: [],
    gullies: [], drifts: [], landmarks: [], spines: [], blocks: [], caves: [], crowds: [], scenery: [], moods: [], markers: [], crates: [], views: [],
  };
  let z = 0;
  let x = 0;
  for (const p of pieces) {
    const at = <T extends { z: number }>(list: T[] | undefined): T[] => (list ?? []).map((q) => ({ ...q, z: q.z + z }));
    const span = <T extends { from: number; to: number }>(list: T[] | undefined): T[] => (list ?? []).map((q) => ({ ...q, from: q.from + z, to: q.to + z }));
    out.sections.push({ name: p.name, z });
    // Each list a section leaves out is calm there, and not whatever the one before ended on.
    const still = (v: number): Key[] => [{ z: 20, v }, { z: p.length - 20, v }];
    for (const [key, rest] of [['grade', 0.3], ['halfWidth', 30], ['forest', 0.8], ['rollers', 0.1], ['tilt', 0], ['bank', 1]] as const) {
      out[key]!.push(...at(p[key] ?? still(rest)));
    }
    out.edges!.push(...(p.edges ?? []).map((e) => ({ ...e, index: e.index + (e.on === 'cliff' ? out.cliffs!.length : out.gaps!.length) })));
    for (const key of ['cliffs', 'drifts'] as const) for (const q of p[key] ?? []) (out[key] as unknown[]).push({ ...q, edge: at(q.edge) });
    for (const key of ['gaps', 'gullies', 'spines'] as const) for (const q of p[key] ?? []) (out[key] as unknown[]).push({ ...q, path: at(q.path) });
    for (const key of ['kickers', 'stands', 'rocks', 'decks', 'ice', 'landmarks', 'blocks', 'crowds', 'scenery', 'moods', 'markers', 'crates', 'views'] as const) (out[key] as unknown[]).push(...at<{ z: number }>(p[key]));
    for (const key of ['walls', 'fog', 'fences', 'lifts', 'caves'] as const) (out[key] as unknown[]).push(...span<{ from: number; to: number }>(p[key]));
    out.rails.push(...at(p.rails));
    if (p.podium) out.podium = { ...p.podium, z: p.podium.z + z };
    out.pennants!.push(...(p.pennants ?? []).map((q) => q + z));
    out.line.push(...p.line.filter((q, i) => i > 0 || z === 0).map((q) => ({ z: q.z + z, x: q.x + x })));
    x += p.line[p.line.length - 1].x;
    z += p.length;
  }
  out.length = z;
  out.line.push({ z: z + whole.runout + 520, x });
  return out;
}
