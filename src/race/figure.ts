// Draws one racer from its simulation state, with a name tag.

import * as THREE from 'three';
import { Character, buildCharacter } from '../art/character';
import { RiderPoser } from '../art/ride-pose';
import { forward } from '../sim/rider';
import { normal } from '../sim/terrain';
import { MOVES, MoveId } from '../sim/tricks';
import type { Racer } from './race';

const PIVOT = 0.95; // flips turn around the hips, not the feet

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
  private readonly spot = new THREE.Group(); // tips and spins in a super move
  private readonly ch: Character;
  private readonly poser: RiderPoser;
  private show = 0; // extra rotation in a super move, eased out when it ends
  private laid = 0; // how far a super move has tipped the rider over
  private laidKind: MoveId = 'helicopter';
  private cheered = false;

  constructor(private readonly racer: Racer) {
    this.ch = buildCharacter(racer.member.look, racer.member.ride);
    this.poser = new RiderPoser(this.ch);
    this.ch.root.position.y = -PIVOT;
    this.tumble.position.y = PIVOT;
    this.tumble.add(this.spot);
    this.spot.add(this.ch.root);
    this.tag = nameTag(racer.member.name.split(' ')[0], racer.isPlayer ? '#ffc928' : '#ffffff');
    this.tag.position.y = 2.5;
    this.root.add(this.tumble, this.tag);
  }

  /** waiting is true while the riders stand in the gate. */
  update(camera: THREE.Camera, dt: number, waiting = false): void {
    const s = this.racer.sim;
    const n = s.grounded ? normal(s.pos.x, s.pos.z) : { x: 0, y: 1, z: 0 };
    up.set(n.x, n.y, n.z);
    const f = forward(s);
    fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * n.x + f.y * n.y + f.z * n.z)).normalize();
    right.crossVectors(up, fwd).normalize();
    face.setFromRotationMatrix(basis.makeBasis(right, up, fwd));
    this.root.position.set(s.pos.x, s.pos.y, s.pos.z);
    this.tumble.quaternion.copy(face);
    const move = s.air.move && s.air.move.phase !== 'recover' ? s.air.move.id : null;
    const inSuper = move !== null && MOVES[move].isSuper;
    if (inSuper) {
      this.laidKind = move;
      this.show = s.air.showAngle;
    } else this.show += (Math.round(this.show / (Math.PI * 2)) * Math.PI * 2 - this.show) * (1 - Math.exp(-16 * dt));
    this.laid += ((inSuper ? 1 : 0) - this.laid) * (1 - Math.exp(-9 * dt));
    const { laid, show } = this;
    if (this.laidKind === 'helicopter') this.spot.rotation.set(-laid * 1.45, show, 0, 'YXZ');
    else if (this.laidKind === 'cannonball') this.spot.rotation.set(laid * 1.3, 0, show, 'XYZ');
    else this.spot.rotation.set(-laid * 1.5, 0, Math.sin(show * 0.2) * 0.25 * laid, 'XYZ');
    if (s.air.flip !== 0) {
      // Flips turn around the direction of travel, whichever way the board points.
      axis.set(s.vel.z, 0, -s.vel.x).normalize();
      this.tumble.quaternion.premultiply(turn.setFromAxisAngle(axis, s.air.flip));
    }
    // Stand ready in the gate. Once stopped after the line, show how the event went.
    const over = this.racer.finishTime !== null && Math.hypot(s.vel.x, s.vel.z) < 3;
    if (over && !this.cheered && this.racer.place <= 3) this.ch.play('cheer');
    this.cheered = over;
    this.ch.hold(waiting ? 'gate' : over ? (this.racer.place <= 3 ? 'win' : 'lose') : null);
    this.poser.update(s, this.racer.input, dt);
    const d = camera.position.distanceTo(this.root.position);
    this.tag.visible = !this.racer.isPlayer && d > 4 && d < 140;
    const k = Math.max(1, d / 16);
    this.tag.scale.set(2.4 * k, 0.6 * k, 1);
    this.tag.position.y = 2.3 + 0.3 * k;
  }

  dispose(): void {
    this.ch.dispose();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}
