// The score, the chain, the meter and the rail balance, drawn with plain page elements.

import { COMBO } from './sim/combo';
import type { Rider } from './sim/rider';
import { MOVES, scoreAir } from './sim/tricks';

const get = (id: string): HTMLElement => document.getElementById(id)!;
const num = (n: number): string => Math.round(n).toLocaleString('en-US');

export class TrickHud {
  private score = get('score');
  private grade = get('grade');
  private name = get('name');
  private chain = get('chain');
  private clock = get('clock');
  private clockFill = this.clock.firstElementChild as HTMLElement;
  private meter = get('meter');
  private meterFill = this.meter.firstElementChild as HTMLElement;
  private meterText = this.meter.lastElementChild as HTMLElement;
  private balance = get('balance');
  private needle = this.balance.firstElementChild as HTMLElement;
  private shown = 0;
  private gradeTime = 0;
  private nameTime = 0;

  reset(): void {
    this.shown = 0;
    this.gradeTime = 0;
    this.nameTime = 0;
  }

  private flash(text: string, cls: string, seconds = 1.3): void {
    this.grade.textContent = text;
    this.grade.className = cls;
    this.gradeTime = seconds;
  }

  /** Call once per simulation step, so nothing is missed between frames. */
  events(r: Rider): void {
    const s = r.score;
    for (const e of r.events) {
      if (e === 'trick' && s.last) {
        this.name.textContent = `${s.last.name}  ${num(s.last.points)}${s.last.repeat > 0 ? '  (seen it)' : ''}`;
        this.nameTime = 2.4;
      } else if (e === 'perfect') this.flash('PERFECT', 'perfect');
      else if (e === 'sketchy') this.flash('SKETCHY', 'sketchy');
      else if (e === 'pop') this.flash('NICE POP', 'perfect', 0.7);
      else if (e === 'banked') this.flash(`+${num(s.lastPaid)}`, 'banked', 1.8);
      else if (e === 'lost') this.flash('COMBO LOST', 'lost', 1.8);
      else if (e === 'lit') this.flash('FULL SEND', 'perfect', 1.8);
    }
  }

  draw(r: Rider, dt: number): void {
    const s = r.score;
    this.shown += (s.total - this.shown) * Math.min(1, dt * 8);
    if (Math.abs(s.total - this.shown) < 1) this.shown = s.total;
    this.score.textContent = num(this.shown);

    this.gradeTime -= dt;
    if (this.gradeTime <= 0) this.grade.textContent = '';
    this.nameTime -= dt;
    const live = r.rail || r.grounded ? null : scoreAir(r.air, 0);
    const m = r.air.move?.phase === 'hold' ? r.air.move : null;
    if (live || m) {
      const held = m ? `${MOVES[m.id].name} ${num(m.points)}` : '';
      this.name.textContent = [live?.name, held].filter(Boolean).join(' + ');
      this.nameTime = 0.2;
    } else if (this.nameTime <= 0) this.name.textContent = '';

    if (s.mult > 0) {
      const b = document.createElement('b');
      b.textContent = ` x${s.mult}`;
      this.chain.replaceChildren(num(s.pot), b);
    } else this.chain.textContent = '';
    this.clock.style.visibility = s.mult > 0 ? 'visible' : 'hidden';
    this.clockFill.style.transform = `scaleX(${Math.max(0, s.clock / COMBO.window)})`;

    this.meterFill.style.transform = `scaleX(${s.meter})`;
    this.meter.classList.toggle('lit', s.lit > 0);
    this.meterText.textContent = s.lit > 0 ? 'PRESS I IN THE AIR' : '';

    this.balance.style.display = r.rail ? 'block' : 'none';
    if (r.rail) this.needle.style.left = `${50 + r.rail.balance * 50}%`;
  }
}
