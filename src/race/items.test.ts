import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CAST } from '../art/cast';
import { BIG_MOUNTAIN } from '../course/big-mountain';
import { FIRST_CHAIR } from '../course/first-chair';
import { pilot } from '../course/pilot';
import { DIRS } from '../sim/fight';
import { ITEM, ItemKind } from '../sim/items';
import { setRails } from '../sim/rails';
import { NO_INPUT, createRider, stepRider } from '../sim/rider';
import { RAILS, TERRAIN, centerX, height, loadCourse } from '../sim/terrain';
import { Band, LOOT, aimAhead, bandOf, drawItem, toGap } from './loot';
import { Race, RaceEvent, RaceSetup } from './race';

vi.setConfig({ testTimeout: 120000 });
const DT = 1 / 120;
const NO_FIST = { press: null, bail: false };
const base: RaceSetup = { entrants: CAST, player: 0, mode: 'race', skill: 0.5, closeness: 0, seed: 1, countdown: 0 };
const use = (course: typeof BIG_MOUNTAIN): void => {
  loadCourse(course);
  setRails(RAILS);
};
/** Put a rider on the snow here, riding straight down. */
function put(race: Race, who: number, dx: number, z: number, speed: number): void {
  const s = race.racers[who].sim;
  const x = centerX(z) + dx;
  Object.assign(s, { pos: { x, y: height(x, z), z }, vel: { x: 0, y: 0, z: speed }, yaw: 0, grounded: true, crashed: 0, ghost: 0 });
}
afterAll(() => use(FIRST_CHAIR));

describe('who gets what', () => {
  const share = (band: Band): Record<ItemKind, number> => {
    const n = { wax: 0, snowball: 0, airbag: 0, rope: 0 };
    for (let i = 0; i < 1000; i++) n[drawItem(band, i / 1000)] += 0.1;
    return n;
  };

  it('goes by the gap in seconds and not by place', () => {
    expect(bandOf(1, 0)).toBe('leader');
    expect(bandOf(8, 3.5)).toBe('pack');
    expect(bandOf(2, 4.5)).toBe('back');
  });

  it('gives the leader cover, and speed to whoever is far behind', () => {
    const [leader, pack, back] = [share('leader'), share('pack'), share('back')];
    expect(leader.airbag).toBeGreaterThan(80);
    expect(leader.snowball + leader.rope).toBe(0);
    expect(back.wax).toBeCloseTo(50, 0);
    expect(back.wax).toBeGreaterThan(pack.wax);
    expect(pack.snowball).toBeGreaterThan(back.snowball);
  });
});

describe('items in a race', () => {
  beforeAll(() => use(BIG_MOUNTAIN));

  it('come out of crates, and can be used once the tag stops flipping', () => {
    const race = new Race(base);
    const me = race.player!;
    for (let i = 0; i < 10; i++) race.step(NO_INPUT, DT);
    const row = race.crates!.spots.find((c) => c.row)!;
    put(race, me.index, row.x - centerX(row.z - 5), row.z - 5, 20);
    const seen: RaceEvent[] = [];
    for (let i = 0; i < 60 && !me.item; i++) {
      race.step(NO_INPUT, DT);
      seen.push(...race.events);
    }
    expect(me.item).not.toBe(null);
    expect(seen.some((e) => e.type === 'crate' && e.who === me.index && e.item === me.item)).toBe(true);
    me.item = 'wax';
    race.step(NO_INPUT, DT, { item: true, fist: NO_FIST });
    expect(me.item).toBe('wax');
    for (let t = 0; t < LOOT.flip; t += DT) race.step(NO_INPUT, DT);
    race.step(NO_INPUT, DT, { item: true, fist: NO_FIST });
    expect(me.item).toBe(null);
    expect(me.sim.wax).toBeGreaterThan(0);
  });

  it('are left out of trick events', () => {
    expect(new Race({ ...base, mode: 'tricks' }).crates).toBe(null);
  });

  it('hit the rider ahead, and not again for two seconds', () => {
    const race = new Race({ ...base, entrants: CAST.slice(0, 2), fights: false });
    race.step(NO_INPUT, DT);
    const [me, rival] = race.racers;
    put(race, 0, 0, 200, 25);
    put(race, 1, 0, 220, 25);
    const splats = (seconds: number): number => {
      let n = 0;
      me.item = 'snowball';
      for (let t = 0; t < seconds; t += DT) {
        race.step(pilot(me.sim), DT, { item: t === 0, fist: NO_FIST });
        n += race.events.filter((e) => e.type === 'item' && e.kind === 'splat' && e.target === 1).length;
      }
      return n;
    };
    expect(splats(1.5)).toBe(1);
    expect(rival.mercy).toBeGreaterThan(0);
    rival.mercy = 99;
    expect(splats(1.5)).toBe(0);
  });

  it('never slow anybody down right before a crevasse', () => {
    const gap = TERRAIN.course.gaps![0];
    const edge = Math.min(...gap.path.map((p) => p.z - p.width / 2));
    expect(toGap(edge - 100)).toBeCloseTo(100);
    const hitsAt = (back: number): number => {
      const race = new Race({ ...base, entrants: CAST.slice(0, 2), fights: false });
      race.step(NO_INPUT, DT);
      let n = 0;
      // Thrown from right behind, so it lands at once.
      put(race, 1, 0, edge - back, 30);
      put(race, 0, 0, edge - back - 5, 30);
      race.racers[0].item = 'snowball';
      for (let i = 0; i < 40; i++) {
        race.step(NO_INPUT, DT, { item: i === 0, fist: NO_FIST });
        n += race.events.filter((e) => e.type === 'item' && e.kind === 'splat').length;
      }
      return n;
    };
    expect(hitsAt(45)).toBe(0);
    expect(hitsAt(160)).toBe(1);
  });

  it('only ever aim ahead', () => {
    const at = (x: number, z: number): ReturnType<typeof createRider> => Object.assign(createRider(), { pos: { x, y: 0, z } });
    const list = [at(0, 100), at(0, 90), at(30, 105), at(2, 130), at(0, 140)];
    expect(aimAhead(list, 0, 60, 0, () => true)).toBe(3);
    expect(aimAhead(list, 0, 60, 0, (i) => i !== 3)).toBe(4);
    expect(aimAhead(list, 0, 20, 0, () => true)).toBe(null);
  });

  it('a rope ends in a fight, with the one who threw it attacking', () => {
    const race = new Race({ ...base, entrants: CAST.slice(0, 2) });
    while (race.time < 5.1) race.step(NO_INPUT, DT);
    const [me] = race.racers;
    put(race, 0, 0, 200, 25);
    put(race, 1, 0, 225, 25);
    me.item = 'rope';
    for (let i = 0; i < 120 * 4 && !me.fight; i++) race.step(pilot(me.sim), DT, { item: i === 0, fist: NO_FIST });
    expect(me.fight?.attacker).toBe(me.side);
  });
});

describe('rivals', () => {
  it('use what they find, fight each other, and leave the player some peace', () => {
    for (const course of [BIG_MOUNTAIN, FIRST_CHAIR]) {
      use(course);
      const race = new Race({ ...base, skill: 0.75, seed: 3 });
      const me = race.player!.index;
      let used = 0;
      let fights = 0;
      let freeAt = -Infinity;
      let aimedAt = -Infinity;
      for (let i = 0; i < 120 * 300 && race.phase !== 'done'; i++) {
        race.step(pilot(race.player!.sim), DT);
        for (const e of race.events) {
          if (e.type === 'item' && ['wax', 'puff', 'throw'].includes(e.kind)) used++;
          if (e.type === 'item' && e.kind === 'throw' && e.target === me) {
            expect(race.time - aimedAt).toBeGreaterThan(LOOT.spare);
            aimedAt = race.time;
          }
          if (e.type !== 'fight') continue;
          if (e.events.includes('grab')) fights++;
          if (e.a !== me) continue;
          if (e.events.includes('grab') && e.f.attacker === 1) expect(race.time - freeAt).toBeGreaterThan(20);
          if (e.f.phase === 'apart') freeAt = race.time;
        }
      }
      expect(race.phase).toBe('done');
      expect(used).toBeGreaterThan(8);
      expect(fights).toBeGreaterThan(0);
      // Nobody is in more fights than they would start.
      for (const r of race.racers) expect(r.temper.started).toBeLessThanOrEqual(r.temper.habits.most + 2);
    }
  });
});

describe('Rocket Wax', () => {
  it('never overshoots a landing, wherever it is used', () => {
    for (const course of [BIG_MOUNTAIN, FIRST_CHAIR]) {
      use(course);
      const r = createRider();
      let next = 60;
      while (!r.finished && r.time < 300) {
        if (r.pos.z > next && r.grounded) {
          next = r.pos.z + 20;
          const q = structuredClone(r);
          q.wax = ITEM.wax.seconds;
          for (let t = 0; t < 9 && !q.finished; t += DT) {
            stepRider(q, pilot(q), DT);
            if (q.events.includes('crash') || q.events.includes('fell')) throw new Error(`wax at ${Math.round(r.pos.z)} went down at ${Math.round(q.pos.z)} on ${course.id}`);
          }
        }
        stepRider(r, pilot(r), DT);
      }
      expect(r.finished).toBe(true);
    }
  });
});

describe('the cornice in First Chair', () => {
  it('is a place where Mabel can knock Duke off the mountain', () => {
    use(BIG_MOUNTAIN);
    const lip = BIG_MOUNTAIN.cliffs!.find((c) => c.cornice)!.edge[0].z;
    const race = new Race({ ...base, entrants: [CAST.find((c) => c.id === 'mabel')!, CAST.find((c) => c.id === 'duke')!], items: false });
    while (race.time < 5.1) race.step(NO_INPUT, DT);
    const [mabel, duke] = race.racers;
    duke.temper.fists = () => NO_FIST;
    put(race, 0, -8, lip - 90, 30);
    put(race, 1, -6.8, lip - 90, 30);
    expect(race.startFight(0, 1)).toBe(true);
    let high = 0;
    for (let i = 0; i < 120 * 8; i++) {
      const f = mabel.fight;
      const mine = f?.phase === 'ready' && f.attacker === mabel.side && f.t > 0.2;
      race.step(NO_INPUT, DT, { item: false, fist: { press: mine ? DIRS[f.hits[mabel.side] % 4] : null, bail: false } });
      if (duke.crashes && !duke.sim.grounded) high = Math.max(high, duke.sim.pos.y - height(duke.sim.pos.x, duke.sim.pos.z));
    }
    expect(duke.injuries).toEqual(['knockdown']);
    expect(high).toBeGreaterThan(12);
    expect(mabel.crashes).toBe(0);
  });
});
