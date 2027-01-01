// The pause sheet: every key in the game on one oversized lift ticket, and the two choices that
// belong to the interface. The only place with the full list.

import { box, make } from './dom';
import { keyCap, paper } from './paper';
import { MOVES } from '../sim/tricks';
import { calm, setCalm } from './settings';

type Group = [string, [string[], string][]];
const SNOW: Group = ['On the snow', [[['A', 'D'], 'Steer'], [['W'], 'Tuck'], [['S'], 'Brake'], [['Space'], 'Hold, let go to jump'], [['E'], 'Use item']]];
const AIR: Group = ['In the air', [[['A', 'D'], 'Spin'], [['W', 'S'], 'Flip'], [['J', 'K', 'L'], 'Grab, alone or in pairs'], [['I'], MOVES.helicopter.name], [['I', 'W'], MOVES.cannonball.name], [['I', 'S'], MOVES.nap.name]]];
// The last three need a full meter, and the sheet says so under the list.
const RAIL: Group = ['On a rail', [[['A', 'D'], 'Balance'], [['J', 'K', 'L'], 'Change the grind'], [['Space'], 'Jump off']]];
const FIGHT: Group = ['In a fight', [[['W', 'A', 'S', 'D'], 'Swing and block'], [['Shift'], 'Bail out']]];
const ANY: Group = ['Any time', [[['R'], 'Last checkpoint'], [['T'], 'Back to the gate'], [['C'], 'Camera'], [['M'], 'Sound'], [['Esc'], 'Pause']]];
const COLUMNS: Group[][] = [[SNOW, RAIL], [AIR], [FIGHT, ANY]];

export class PauseSheet {
  readonly el = box('kd-pause');
  private motion = make('b');
  open = false;

  constructor(private forget: () => void) {
    const sheet = box('sheet', paper(980, 560, 31), make('i', 'hole'), make('h1', '', 'Catching your breath'));
    const cols = box('cols');
    for (const groups of COLUMNS) {
      const col = box('col');
      for (const group of groups) {
        const [title, rows] = group;
        const part = box('part', make('h2', '', title));
        for (const [keys, text] of rows) part.append(box('row', box('keys', ...keys.map(keyCap)), text));
        if (group === AIR) part.append(make('p', '', 'The I moves need a full meter. Let go of everything before you land.'));
        col.append(part);
      }
      cols.append(col);
    }
    sheet.append(cols, box('foot', keyCap('Esc'), 'Ride on', keyCap('V'), 'Motion: ', this.motion, keyCap('H'), 'Teach me the keys again'));
    this.el.append(sheet);
    this.el.hidden = true;
    this.label();
  }

  private label(): void {
    this.motion.textContent = calm() ? 'less' : 'full';
  }

  toggle(): boolean {
    this.open = !this.open;
    this.el.hidden = !this.open;
    document.documentElement.classList.toggle('kd-paused', this.open);
    return this.open;
  }

  /** Keys that belong to the sheet while it is open. True when the key was used. */
  key(code: string): boolean {
    if (!this.open) return false;
    if (code === 'KeyV') {
      setCalm(!calm());
      this.label();
    } else if (code === 'KeyH') {
      this.forget();
      this.toggle();
    } else return false;
    return true;
  }
}
