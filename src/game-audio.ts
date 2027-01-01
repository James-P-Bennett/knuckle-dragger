// Connects the ride to the sound engine: what the player's rider is doing, where they are on the
// mountain, and which sound each simulation event means.

import type * as THREE from 'three';
import { GameAudio, type Ride, rideStateOf } from './audio';
import { grindRail } from './sim/grind';
import type { Input, Rider } from './sim/rider';
import { HALF_WIDTH, TERRAIN, centerX, halfWidthAt, height } from './sim/terrain';
import { clamp } from './sim/vec';

export class PlayerSound {
  readonly audio = new GameAudio();
  private turning = false;
  private muted = false;

  start(): void {
    this.audio.start().catch((e) => console.warn('sound did not load', e));
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.audio.mixer.setMasterVolume(this.muted ? 0 : 1);
    return this.muted;
  }

  /** After every simulation step. */
  step(r: Rider, ride: Ride): void {
    const a = this.audio;
    const s = r.score;
    a.riderEvents(r, ride);
    for (const e of r.events) {
      if (e === 'tree') a.event('tree');
      else if (e === 'grab') a.event('grab');
      else if (e === 'super') a.event('super');
      else if (e === 'trick') a.event('trick', { step: s.mult - 1 });
      else if (e === 'banked') a.event('bank', { power: clamp(s.lastPaid / 12000, 0, 1) });
      else if (e === 'lost') a.event('chainLost');
      else if (e === 'lit') a.event('meterFull');
      else if (e === 'finish') {
        a.event('finish');
        a.event('cheer', { power: 1 });
      }
    }
    // One whoosh each time a spin or flip starts.
    const turning = !r.grounded && !r.rail && (Math.abs(r.air.spinVel) > 3 || Math.abs(r.air.flipVel) > 3);
    if (turning && !this.turning) a.event('spin', { power: r.air.boost > 1 ? 0.9 : 0.5 });
    this.turning = turning;
  }

  /** Every frame, after the camera has moved. */
  frame(r: Rider, input: Input, ride: Ride, camera: THREE.Camera, fog: number, dt: number): void {
    const state = rideStateOf(r, input, ride);
    if (r.rail) state.rail = grindRail(r.rail).kind === 'log' ? 'wood' : 'metal';
    this.audio.player.update(state, dt);

    const { x, z } = r.pos;
    const edge = halfWidthAt(z);
    let lift = null;
    let best = 160;
    for (const t of TERRAIN.towers) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < best) {
        best = d;
        lift = { x: t.x, y: height(t.x, t.z) + 12, z: t.z };
      }
    }
    const gate = Math.min(...[0, TERRAIN.course.length, ...TERRAIN.checkpoints.map((c) => c.z)].map((g) => Math.abs(g - z)));
    this.audio.world.update(
      {
        trees: clamp((Math.abs(x - centerX(z)) - edge * 0.4) / (HALF_WIDTH * 0.6), 0.15, 1),
        fog,
        crowd: clamp(1 - Math.abs(TERRAIN.course.length - z) / 220, 0, 1),
        flags: clamp(1 - gate / 45, 0, 1),
        lift,
      },
      dt,
    );
    const m = camera.matrixWorld.elements;
    this.audio.frame(dt, { pos: camera.position, right: { x: m[0], y: m[1], z: m[2] } });
  }
}
