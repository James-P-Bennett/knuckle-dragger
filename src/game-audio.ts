// Connects the ride to the sound engine: what the player's rider is doing, where they are on the
// mountain, and which sound each simulation event means.

import type * as THREE from 'three';
import { GameAudio, type Ride, rideStateOf } from './audio';
import type { Input, Rider } from './sim/rider';
import { HALF_WIDTH, TERRAIN, centerX, halfWidthAt, height } from './sim/terrain';
import { clamp } from './sim/vec';

export class PlayerSound {
  readonly audio = new GameAudio();
  private muted = false;
  private hushed = false;

  start(): void {
    this.audio.start().catch((e) => console.warn('sound did not load', e));
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.volume();
    return this.muted;
  }

  /** Silence while the game is paused, whatever the sound key says. */
  hush(on: boolean): void {
    if (on === this.hushed) return;
    this.hushed = on;
    this.volume();
  }

  private volume(): void {
    this.audio.mixer.setMasterVolume(this.muted || this.hushed ? 0 : 1);
  }

  /** After every simulation step. */
  step(r: Rider, ride: Ride, podium = true): void {
    this.audio.riderEvents(r, ride, undefined, undefined, podium);
    if (r.struck && r.events.includes('crash')) this.audio.event('tree');
  }

  /** Every frame, after the camera has moved. */
  frame(r: Rider, input: Input, ride: Ride, camera: THREE.Camera, fog: number, dt: number): void {
    this.audio.player.update(rideStateOf(r, input, ride), dt);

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
