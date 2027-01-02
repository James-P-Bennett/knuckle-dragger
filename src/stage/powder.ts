// Snow thrown up by the riders in a scene. Its own dice, so it flies the same way every time.

import * as THREE from 'three';
import type { Rider } from '../sim/rider';
import { rng } from '../sim/terrain';

const COUNT = 700;

function flake(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.arc(16, 16, 15, 0, Math.PI * 2);
  g.fill();
  return new THREE.CanvasTexture(c);
}

export class Powder {
  private pos = new Float32Array(COUNT * 3).fill(-9999);
  private vel = new Float32Array(COUNT * 3);
  private life = new Float32Array(COUNT);
  private geo = new THREE.BufferGeometry();
  private points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private next = 0;
  private dice = rng(7);

  constructor(private scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({ map: flake(), color: 0xe4eefc, size: 0.16, transparent: true, alphaTest: 0.5 }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  /** side below zero throws it left, above zero right, 0 both ways. up is meters over the feet. */
  throw(r: Rider, amount: number, side = 0, power = 1, up = 0.1): void {
    const { pos, vel, dice } = this;
    for (let i = 0; i < amount; i++) {
      const k = this.next++ % COUNT;
      const way = side || (dice() < 0.5 ? -1 : 1);
      pos[k * 3] = r.pos.x + (dice() - 0.5) * 0.5;
      pos[k * 3 + 1] = r.pos.y + up;
      pos[k * 3 + 2] = r.pos.z + (dice() - 0.5) * 0.5;
      vel[k * 3] = r.vel.x * 0.5 + way * (1 + dice() * 4) * power;
      vel[k * 3 + 1] = (0.5 + dice() * 3) * power;
      vel[k * 3 + 2] = r.vel.z * 0.5 + (dice() - 0.5) * 3;
      this.life[k] = (0.45 + dice() * 0.4) * power;
    }
  }

  /** After every step of the scene. */
  step(r: Rider, brake: boolean): void {
    if (r.events.includes('crash')) this.throw(r, 70);
    else if (r.events.includes('land')) this.throw(r, 45);
    const speed = Math.hypot(r.vel.x, r.vel.z);
    if (!r.grounded || speed < 6) return;
    if (r.crashed > 0) this.throw(r, 2);
    else if (brake || Math.abs(r.lean) > 0.25) this.throw(r, brake ? 3 : 1, -Math.sign(r.lean));
  }

  /** Two riders locked together plow more snow than one. */
  plow(r: Rider): void {
    if (r.grounded) this.throw(r, 1, 0, 0.7);
  }

  update(dt: number, camera: THREE.Vector3): void {
    const { pos, vel, life } = this;
    for (let k = 0; k < COUNT; k++) {
      if (life[k] <= 0) continue;
      life[k] -= dt;
      vel[k * 3 + 1] -= 12 * dt;
      for (let i = 0; i < 3; i++) pos[k * 3 + i] += vel[k * 3 + i] * dt;
      // A flake right at the lens would be a white blob.
      if (life[k] <= 0 || Math.hypot(pos[k * 3] - camera.x, pos[k * 3 + 1] - camera.y, pos[k * 3 + 2] - camera.z) < 1.2) {
        life[k] = 0;
        pos[k * 3 + 1] = -9999;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.points);
    this.geo.dispose();
    this.points.material.map?.dispose();
    this.points.material.dispose();
  }
}
