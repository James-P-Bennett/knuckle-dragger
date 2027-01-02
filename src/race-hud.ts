// Everything a race puts on the screen: the gate menu, the countdown, the player's place and gap,
// the running order and the results.

import type { CastMember } from './art/cast';
import { type Mode, type Race, type Racer, TEETH } from './race/race';
import { COURSES, TERRAIN } from './sim/terrain';
import { ordinal, runScreen } from './ui/run-screen';
import { SelectScreen } from './ui/select';

export { ordinal };

export const LEVELS = [
  { name: 'Easy', skill: 0.15, line: 'They say sorry.' },
  { name: 'Medium', skill: 0.45, line: 'They hold grudges.' },
  { name: 'Hard', skill: 0.75, line: 'They brought elbows.' },
  { name: 'Brutal', skill: 1, line: 'They know your car.' },
];

/** What the gate says about each course. */
const COURSE_LINES: Record<string, string> = { 'first-chair': 'Your mom could do it.', 'big-mountain': 'Full of bad ideas.' };

export const clock = (t: number): string => {
  const c = Math.round(t * 100);
  return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};
const points = (n: number): string => Math.round(n).toLocaleString('en-US');
export const firstName = (c: CastMember): string => c.name.split(' ')[0];

/** The gap that matters to this rider: to whoever is just ahead, or to second place when leading. */
export function gapLine(standings: readonly Racer[], me: Racer, mode: Mode = 'race'): string {
  const near = me.place === 1 ? standings[1] : standings[me.place - 2];
  if (!near) return '';
  const off = Math.abs(me.gap - near.gap);
  if (mode === 'tricks' ? off < 1 : off < 0.1) return `${mode === 'tricks' ? 'Level' : 'Neck and neck'} with ${firstName(near.member)}`;
  const gap = mode === 'tricks' ? `${points(off)} points` : `${off.toFixed(1)} s`;
  return `${gap} ${me.place === 1 ? 'ahead of' : 'behind'} ${firstName(near.member)}`;
}

const get = (id: string): HTMLElement => document.getElementById(id)!;
function make(tag: string, text = '', cls = ''): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}

export class RaceHud {
  private gate = new SelectScreen();
  private results = get('results');
  private ui = runScreen();
  private racing = false;
  private counting = false; // from the gate until the first frame of riding
  private wait = 0;
  private tock = 0;
  private snowy = new Set<string>(); // who has snow on the face, so that each hit winces once

  constructor() {
    document.body.append(this.gate.el);
  }

  /** Clear everything, for a ride without a race. */
  hide(): void {
    this.gate.hide();
    this.results.hidden = true;
    this.racing = this.counting = false;
    this.ui.reset();
    this.ui.scoring = true;
    document.body.classList.remove('menu');
  }

  showGate(c: CastMember, level: number, mode: Mode): void {
    this.hide();
    this.ui.wear(c);
    const { course } = TERRAIN;
    const courses = Object.values(COURSES);
    this.gate.show({
      who: c,
      course: { name: course.name, line: COURSE_LINES[course.id] ?? 'Nobody has tried it.', at: courses.indexOf(course), of: courses.length, extra: `${(course.length / 1000).toFixed(1)} km` },
      event: { ...(mode === 'race' ? { name: 'Race', line: 'First one down wins.' } : { name: 'Tricks', line: 'Most points wins.' }), at: mode === 'race' ? 0 : 1, of: 2 },
      rivals: { ...LEVELS[level], at: level, of: LEVELS.length },
    });
    document.body.classList.add('menu');
  }

  start(): void {
    this.hide();
    this.racing = this.counting = true;
    this.ui.waiting(true);
    this.wait = 0;
  }

  shout(text: string, seconds: number): void {
    this.ui.callouts.push({ word: text, rank: 4, low: this.counting, seconds });
  }

  showResults(race: Race): void {
    const table = make('table');
    const head = make('tr');
    for (const h of ['', 'Rider', 'Time', 'Score', 'Crashes']) head.append(make('th', h));
    table.append(head);
    for (const r of race.results()) {
      const tr = make('tr', '', r.isPlayer ? 'me' : '');
      const cells = [String(r.place), r.member.name, r.time === null ? 'Did not finish' : clock(r.time), points(r.score), String(r.crashes)];
      for (const c of cells) tr.append(make('td', c));
      table.append(tr);
    }
    const place = race.player!.place;
    this.hide();
    this.results.replaceChildren(make('h1', place === 1 ? 'You win!' : `You came ${ordinal(place)}`), table, make('p', 'Enter to race again, T for the gate'));
    this.results.hidden = false;
    document.body.classList.add('menu');
  }

  draw(race: Race, dt: number): void {
    const { ui } = this;
    const me = race.player!;
    const tricks = race.setup.mode === 'tricks';
    ui.scoring = tricks;
    if (!this.racing) return;
    ui.fighting = me.fight !== null;
    if (this.counting && race.phase !== 'countdown') {
      this.counting = false;
      ui.waiting(false);
    }
    // Painting the clock is the dearest thing on a quiet screen. 20 times a second still looks alive.
    if ((this.tock -= dt) <= 0 || me.finishTime !== null) {
      this.tock = 0.05;
      if (!tricks) ui.corner(clock(me.finishTime ?? race.time));
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.1;
    // Nobody leads anything until the gate opens.
    if (race.phase === 'countdown') return;
    if (race.time < 2) return; // until then the order is only noise from the gate
    ui.place(me.place, race.racers.length);
    ui.gap(gapLine(race.standings, me, race.setup.mode));
    ui.order(race.standings.map((r) => r.member.id), me.member.id);
    for (const { member, teeth, partner, sim } of race.racers) {
      ui.state(member.id, TEETH - teeth, partner !== null);
      if (sim.snowed <= 0) this.snowy.delete(member.id);
      else if (!this.snowy.has(member.id)) {
        this.snowy.add(member.id);
        ui.wince(member.id);
      }
    }
  }
}
