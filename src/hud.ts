// What the rider puts on the run screen: speed, tricks, the chain, the meter, the rail balance,
// the callouts that go with them, and the help that watches what the rider is doing.

import { COMBO } from './sim/combo';
import type { Rider } from './sim/rider';
import { MOVES, scoreAir } from './sim/tricks';
import { runScreen } from './ui/run-screen';

const num = (n: number): string => Math.round(n).toLocaleString('en-US');

export class TrickHud {
  private ui = runScreen();
  private shown = 0;
  private name = '';
  private note = '';
  private nameTime = 0;
  private pot = 0; // as it was before this step, since a crash has already emptied it
  /** What the rider is holding. The game sets it, empty for nothing. */
  item = '';

  reset(): void {
    this.shown = 0;
    this.nameTime = 0;
    this.pot = 0;
    this.ui.callouts.clear();
    this.ui.coach.clear();
  }

  /** Call once per simulation step, so nothing is missed between frames. */
  events(r: Rider): void {
    const s = r.score;
    const c = this.ui.callouts;
    for (const e of r.events) {
      if (e === 'trick' && s.last) {
        this.name = s.last.name;
        this.note = s.last.repeat > 0 ? 'Seen it. Pays less' : '';
        this.nameTime = 2.4;
      } else if (e === 'perfect') c.push({ word: 'Perfect', rank: 1, low: true, seconds: 0.9 });
      else if (e === 'sketchy') c.push({ word: 'Sketchy', rank: 1, low: true, bad: true, seconds: 0.9 });
      else if (e === 'pop') c.push({ word: 'Nice pop', rank: 1, low: true, seconds: 0.7 });
      else if (e === 'banked') c.push({ lead: 'Paid', word: num(s.lastPaid), rank: 2, seconds: 1.4 });
      else if (e === 'crash') c.push({ lead: this.pot > 0 ? `There goes ${num(this.pot)}` : '', word: 'Wipeout', rank: 3, bad: true, seconds: 1.4 });
      else if (e === 'fell') c.push({ lead: this.pot > 0 ? `There goes ${num(this.pot)}` : '', word: 'Mind the gap', rank: 3, bad: true, seconds: 1.4 });
      else if (e === 'lit') c.push({ lead: 'Meter full', word: 'Full send', rank: 3, seconds: 1.4 });
    }
    this.pot = s.pot * s.mult;
  }

  draw(r: Rider, dt: number): void {
    const { ui } = this;
    const s = r.score;
    const speed = Math.hypot(r.vel.x, r.vel.y, r.vel.z);
    ui.speed(String(Math.round(speed * 3.6)));
    this.shown += (s.total - this.shown) * Math.min(1, dt * 8);
    if (Math.abs(s.total - this.shown) < 1) this.shown = s.total;
    if (ui.scoring) ui.corner(num(this.shown));

    this.nameTime -= dt;
    const live = r.rail || r.grounded ? null : scoreAir(r.air, 0);
    const m = r.air.move?.phase === 'hold' ? r.air.move : null;
    if (live || m) {
      this.name = [live?.name, m ? MOVES[m.id].name : ''].filter(Boolean).join(' + ');
      this.note = '';
      this.nameTime = 0.2;
    } else if (this.nameTime <= 0) this.name = this.note = '';
    ui.trick(this.name);
    ui.note(this.note);

    // Before the landing the points are only a promise, so they stand alone.
    const promise = (live?.points ?? 0) + (m?.points ?? 0);
    const points = s.pot + promise;
    ui.pot(points > 0 ? num(points) : '');
    ui.times(s.mult > 0 ? `x${s.mult}` : '');
    ui.fuse(s.mult > 0 ? s.clock / COMBO.window : null);
    ui.meter(s.meter, s.lit > 0);
    ui.balance(r.rail ? r.rail.balance : null);
    ui.item(this.item);
    ui.room = r.grounded && this.name === '' && points <= 0;

    ui.coach.step(
      {
        grounded: r.grounded,
        air: r.airTime,
        tiny: r.air.tiny,
        rail: r.rail !== null,
        lit: s.lit > 0,
        holding: m !== null,
        speed,
        down: r.crashed > 0 || r.pit !== null || r.finished,
        riding: r.time,
        item: ui.itemReady,
        fight: ui.fighting,
      },
      dt,
    );
    ui.step(dt);
  }
}
