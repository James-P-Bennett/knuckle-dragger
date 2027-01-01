// The sound of one rider on snow. Blends the surface loops live from the riding state.

import type { Bank } from './bank';
import type { Mixer, Point, Voice } from './mixer';
import { LayerName, RideState, knockRate, rideMix } from './ride-mix';

interface Running { voices: Voice[]; quiet: number }

// Rivals use fewer layers. Nobody hears the wind in someone else's ears.
const PLAYER_ONLY: readonly LayerName[] = ['wind-low', 'wind-high', 'air-rush'];
const SILENT = 0.0015;

export class RideSound {
  private layers = new Map<LayerName, Running>();
  private lastEdge = 0;
  private biteWait = 0;
  private wasGrounded = true;
  private wasOnRail = false;
  /** 0 to 1. Fog holds the wind back, so the board is all you hear. */
  hush = 0;

  /** isPlayer: full detail in stereo. Otherwise one voice per layer, placed in the world. */
  constructor(private mixer: Mixer, private bank: Bank, private isPlayer: boolean) {}

  update(s: RideState, dt: number, at?: Point): void {
    const mix = rideMix(s);
    const left = this.wasGrounded && !s.grounded;
    const tau = s.grounded ? 0.045 : 0.02; // snow cuts out at once when the board leaves it
    for (const name of Object.keys(mix) as LayerName[]) {
      if (!this.isPlayer && PLAYER_ONLY.includes(name)) continue;
      const want = mix[name];
      if (PLAYER_ONLY.includes(name)) want.gain *= 1 - 0.7 * this.hush;
      let run = this.layers.get(name);
      if (want.gain < SILENT && !run) continue;
      if (!run) {
        const made = this.start(name, at);
        if (!made) continue;
        run = made;
        this.layers.set(name, run);
      }
      const wind = name === 'wind-low' || name === 'wind-high';
      run.voices.forEach((v, i) => {
        v.setGain(want.gain * (this.isPlayer ? 0.72 : 1), wind ? (left ? 0.05 : 0.12) : tau);
        // The two sides run at slightly different speeds and never repeat together.
        v.setRate(want.rate * (i === 0 ? 1 : 0.963), 0.06);
        v.setCutoff(want.cutoff, 0.05);
        if (this.isPlayer) v.setPan(Math.max(-1, Math.min(1, (i === 0 ? -0.75 : 0.75) + want.pan)), 0.06);
        else if (at) v.move(at);
      });
      // Shut down layers nobody can hear.
      run.quiet = want.gain < SILENT ? run.quiet + dt : 0;
      if (run.quiet > 1.5) {
        for (const v of run.voices) v.stop(0.05);
        this.layers.delete(name);
      }
    }
    this.accents(s, dt, at);
    this.wasGrounded = s.grounded;
  }

  private start(name: LayerName, at?: Point): Running | null {
    const voices: Voice[] = [];
    for (let i = 0; i < (this.isPlayer ? 2 : 1); i++) {
      const v = this.bank.play(this.mixer, name, 'effects', { gain: 0, at: this.isPlayer ? undefined : at });
      if (!v) return null;
      voices.push(v);
    }
    return { voices, quiet: 0 };
  }

  private accents(s: RideState, dt: number, at?: Point): void {
    const where = this.isPlayer ? {} : { at };
    if (!!s.rail !== this.wasOnRail) {
      this.wasOnRail = !!s.rail;
      const wood = s.rail === 'wood';
      const gain = 0.5 + 0.5 * Math.min(1, s.speed / 25);
      if (wood) this.bank.play(this.mixer, 'hand-grab', 'effects', { ...where, gain, rate: 0.7 });
      else this.bank.play(this.mixer, s.rail ? 'rail-on' : 'rail-off', 'effects', { ...where, gain, rate: 0.94 + 0.12 * Math.random(), echo: 0.12 });
    }
    if (Math.random() < knockRate(s) * dt) {
      this.bank.play(this.mixer, s.ride === 'board' ? 'knock-board' : 'knock-ski', 'effects', {
        ...where, gain: 0.25 + 0.75 * Math.random() ** 2, rate: 0.88 + 0.26 * Math.random(),
      });
    }
    // The edge setting at the start of a hard turn.
    this.biteWait -= dt;
    const edge = Math.abs(s.edge);
    if (edge > 0.45 && this.lastEdge <= 0.45 && this.biteWait <= 0 && s.grounded && !s.rail && !s.down && s.speed > 8) {
      this.biteWait = 0.35;
      const firm = 1 - 0.7 * (s.surface.powder / (s.surface.packed + s.surface.powder + s.surface.ice || 1));
      this.bank.play(this.mixer, 'bite', 'effects', {
        ...where, gain: firm * Math.min(1, s.speed / 30), rate: 0.9 + 0.2 * Math.random(), pan: Math.sign(s.edge) * 0.3,
      });
    }
    this.lastEdge = edge;
  }

  stop(fade = 0.15): void {
    for (const run of this.layers.values()) for (const v of run.voices) v.stop(fade);
    this.layers.clear();
    this.lastEdge = 0;
    this.wasGrounded = true;
    this.wasOnRail = false;
  }
}
