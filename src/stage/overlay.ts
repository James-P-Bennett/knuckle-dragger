// What lies over the picture of a staged scene: comic panels and the logo. Worked out from the
// second it is given, so it holds still while paused and is right after a jump.

import { setFilm } from '../ui/film';
import { Logo } from '../ui/logo';
import { PanelFrame } from '../ui/panel';
import type { StageScene } from './scene';

export class Overlay {
  private frame: PanelFrame | null = null;
  private logos: Logo[];

  constructor(private def: StageScene, body: HTMLElement) {
    if (def.panels) body.append((this.frame = new PanelFrame()).el);
    this.logos = (def.logo ?? []).map((l) => new Logo(l.line));
    body.append(...this.logos.map((l) => l.el));
    // Both of them bring the run screen along, which has no place here.
    if (this.frame || this.logos.length) setFilm('clean');
  }

  draw(t: number): void {
    this.frame?.draw(this.def.panels!, t);
    this.logos.forEach((l, i) => {
      const { at, until = Infinity } = this.def.logo![i];
      l.draw(t >= at - 1e-6 && t < until ? t - at : null);
    });
  }
}
