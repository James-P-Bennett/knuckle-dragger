// Draws one racer from its simulation state, with a name tag.

import * as THREE from 'three';
import { buildCharacter } from '../art/character';
import { forward } from '../sim/rider';
import { normal } from '../sim/terrain';
import type { Racer } from './race';

const PIVOT = 0.9; // flips turn around the hips, not the feet

const up = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const axis = new THREE.Vector3();
const basis = new THREE.Matrix4();
const face = new THREE.Quaternion();
const turn = new THREE.Quaternion();

function nameTag(name: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '900 38px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.strokeStyle = '#15151d';
  g.strokeText(name, 128, 34);
  g.fillStyle = color;
  g.fillText(name, 128, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false }));
  s.scale.set(2.4, 0.6, 1);
  return s;
}

export class Figure {
  readonly root = new THREE.Group();
  private readonly tumble = new THREE.Group();
  private readonly tag: THREE.Sprite;
  private readonly body: THREE.Group;

  constructor(private readonly racer: Racer) {
    const ch = buildCharacter(racer.member.look, racer.member.ride);
    this.body = ch.body;
    ch.root.position.y = -PIVOT;
    this.tumble.position.y = PIVOT;
    this.tumble.add(ch.root);
    this.tag = nameTag(racer.member.name.split(' ')[0], racer.isPlayer ? '#ffc928' : '#ffffff');
    this.tag.position.y = 2.5;
    this.root.add(this.tumble, this.tag);
  }

  update(camera: THREE.Camera): void {
    const s = this.racer.sim;
    const n = s.grounded ? normal(s.pos.x, s.pos.z) : { x: 0, y: 1, z: 0 };
    up.set(n.x, n.y, n.z);
    const f = forward(s);
    fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * n.x + f.y * n.y + f.z * n.z)).normalize();
    right.crossVectors(up, fwd).normalize();
    face.setFromRotationMatrix(basis.makeBasis(right, up, fwd));
    this.root.position.set(s.pos.x, s.pos.y, s.pos.z);
    this.tumble.quaternion.copy(face);
    this.tumble.rotateZ(s.lean * 0.5);
    if (s.air.showAngle) this.tumble.rotateY(s.air.showAngle);
    if (s.air.flip !== 0) {
      // Flips turn around the direction of travel, whichever way the board points.
      axis.set(s.vel.z, 0, -s.vel.x).normalize();
      this.tumble.quaternion.premultiply(turn.setFromAxisAngle(axis, s.air.flip));
    }
    this.body.rotation.x = s.crashed > 0 ? -1.4 : 0;
    this.body.scale.y = 1 - s.charge * 0.3;
    const d = camera.position.distanceTo(this.root.position);
    this.tag.visible = !this.racer.isPlayer && d > 4 && d < 140;
    const k = Math.max(1, d / 16);
    this.tag.scale.set(2.4 * k, 0.6 * k, 1);
    this.tag.position.y = 2.3 + 0.3 * k;
  }

  dispose(): void {
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}
