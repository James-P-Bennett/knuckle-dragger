// Everything a race puts on the screen: the gate menu, the countdown, the player's place and gap,
// the running order and the results.

import type { CastMember } from './art/cast';
import type { Mode, Race, Racer } from './race/race';

export const LEVELS = [
  { name: 'Easy', skill: 0.15 },
  { name: 'Medium', skill: 0.45 },
  { name: 'Hard', skill: 0.75 },
  { name: 'Brutal', skill: 1 },
];

export const clock = (t: number): string => {
  const c = Math.round(t * 100);
  return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};
export const ordinal = (n: number): string => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`;
const points = (n: number): string => Math.round(n).toLocaleString('en-US');
export const firstName = (c: CastMember): string => c.name.split(' ')[0];

/** The gap that matters to this rider: to whoever is just ahead, or to second place when leading. */
export function gapLine(standings: readonly Racer[], me: Racer, mode: Mode = 'race'): string {
  const near = me.place === 1 ? standings[1] : standings[me.place - 2];
  if (!near) return '';
  const off = Math.abs(me.gap - near.gap);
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
  private gate = get('gate');
  private panel = get('race');
  private place = get('place');
  private gap = get('gap');
  private board = get('board');
  private big = get('big');
  private results = get('results');
  private bigTime = 0;
  private wait = 0;

  /** Clear everything, for a ride without a race. */
  hide(): void {
    for (const e of [this.gate, this.panel, this.results]) e.hidden = true;
    this.big.textContent = '';
    this.bigTime = 0;
    document.body.classList.remove('menu');
  }

  showGate(c: CastMember, level: number, mode: Mode): void {
    this.hide();
    const row = (label: string, value: string, keys: string): HTMLElement => {
      const p = make('p', `${label} `);
      p.append(make('b', value), make('small', ` ${keys}`));
      return p;
    };
    this.gate.replaceChildren(
      make('h1', 'Eight riders, one trophy'),
      row('Rider', c.name, 'A D'),
      make('p', c.perk, 'card'),
      make('p', c.flaw, 'card'),
      row('Rivals', LEVELS[level].name, 'W S'),
      row('Event', mode === 'race' ? 'Race' : 'Tricks', 'E'),
      make('p', mode === 'race' ? 'First one down wins.' : 'Highest score wins. Time does not count.', 'card'),
      make('p', 'Press Enter to start', 'go'),
      make('p', 'F to spar with one rival', 'card'),
    );
    this.gate.hidden = false;
    document.body.classList.add('menu');
  }

  start(): void {
    this.hide();
    this.panel.hidden = false;
    this.wait = 0;
  }

  shout(text: string, seconds: number): void {
    this.big.textContent = text;
    this.bigTime = seconds;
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
    if (this.bigTime > 0 && (this.bigTime -= dt) <= 0) this.big.textContent = '';
    this.wait -= dt;
    if (this.panel.hidden || this.wait > 0) return;
    this.wait = 0.1;
    const me = race.player!;
    // Nobody leads anything until the gate opens.
    const racing = race.phase !== 'countdown';
    const spread = race.time > 2; // before that the gaps are only noise from the gate
    this.place.replaceChildren(...(racing ? [ordinal(me.place), make('small', ` of ${race.racers.length}`)] : []));
    this.gap.textContent = racing && spread ? gapLine(race.standings, me, race.setup.mode) : '';
    this.board.replaceChildren(
      ...(racing ? race.standings : []).map((r) => {
        const row = make('div', '', r === me ? 'me' : '');
        const gap = race.setup.mode === 'tricks' ? points(r.sim.score.total) : !spread ? '' : r.place > 1 ? `+${r.gap.toFixed(1)}` : r.finishTime !== null ? clock(r.finishTime) : 'Leader';
        row.append(make('span', `${r.place} ${firstName(r.member)}`), make('span', gap));
        return row;
      }),
    );
  }
}
