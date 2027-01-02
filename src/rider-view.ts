// Draws one rider from the simulation: where they stand, flips and super moves, and a shadow on
// the snow. Everything from the boots up is posed by the cast's own code.

import * as THREE from 'three';
import type { CastMember } from './art/cast';
import { Character, buildCharacter } from './art/character';
import { RiderPoser } from './art/ride-pose';
import { Input, Rider, forward } from './sim/rider';
import { height, normal } from './sim/terrain';
import { MOVES, MoveId } from './sim/tricks';

let disc: THREE.Texture | null = null;
/** A round patch that fades out toward its edge, drawn once and shared by every rider. */
function softDisc(): THREE.Texture {
  if (disc) return disc;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.45, 'rgba(255, 255, 255, 0.85)');
  fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return (disc = new THREE.CanvasTexture(c));
}

// Flips and super moves turn the rider around the middle of the body, not the feet.
const PIVOT = 0.95;
const EDGE = { skis: 0.2, board: 0.14 };
const ORDER = 0.08; // share of the screen on the left that belongs to the running order
const FLAT = new THREE.Vector3(0, 0, 1);

/** A name floating over a rider's head. */
function nameTag(name: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '900 38px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.strokeStyle = '#10131c';
  g.strokeText(name, 128, 34);
  g.fillStyle = '#fff';
  g.fillText(name, 128, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, fog: false }));
  tag.userData.half = (g.measureText(name).width + g.lineWidth) / 512; // half the word, as a share of the picture
  return tag;
}

export class RiderView {
  readonly root = new THREE.Group();
  ch!: Character;
  /** Extra turn of the whole rider in radians, used to square up to someone in a fight. */
  turn = 0;
  private tag: THREE.Sprite | null = null;
  private poser!: RiderPoser;
  private tumble = new THREE.Group();
  private lean = new THREE.Group();
  private shadow: THREE.Mesh;
  private up = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private right = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private basis = new THREE.Matrix4();
  private flipQ = new THREE.Quaternion();
  private rootInv = new THREE.Quaternion();
  private halfWidth = 0; // from the middle of the rider to the outer edge of a board or ski
  private show = 0; // extra body rotation in a super move, eased out when it ends
  private laid = 0; // how far a super move has tipped the rider over
  private laidKind: MoveId = 'helicopter';

  constructor(private scene: THREE.Scene, member: CastMember) {
    this.tumble.position.y = PIVOT;
    this.lean.position.y = -PIVOT;
    this.root.add(this.tumble);
    this.tumble.add(this.lean);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ color: 0x1c2f5c, map: softDisc(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    );
    scene.add(this.root, this.shadow);
    this.setCharacter(member);
  }

  setCharacter(c: CastMember): void {
    this.ch?.dispose();
    this.lean.clear();
    this.ch = buildCharacter(c.look, c.ride);
    this.halfWidth = EDGE[c.ride] * c.look.height;
    this.poser = new RiderPoser(this.ch);
    this.lean.add(this.ch.root);
  }

  /** Forget the last ride: no old pose, move, black eye or half finished flip carries over. */
  reset(): void {
    this.turn = this.show = this.laid = 0;
    this.up.set(0, 0, 0);
    this.ch.aim(null);
    this.ch.setDamage(0);
    this.ch.stop();
    this.ch.hold(null, true);
    this.poser = new RiderPoser(this.ch);
  }

  /** Show the rider's name when they are not right next to the camera. */
  label(name: string, camera: THREE.Camera, on: boolean): void {
    if (!on) {
      if (this.tag) this.tag.visible = false;
      return;
    }
    if (!this.tag) this.scene.add((this.tag = nameTag(name)));
    const d = camera.position.distanceTo(this.root.position);
    const k = Math.max(1, d / 16);
    this.tag.visible = d > 4 && d < 140;
    this.tag.scale.set(2.4 * k, 0.6 * k, 1);
    this.tag.position.copy(this.root.position);
    this.tag.position.y += 2.3 + 0.3 * k;
    if (!this.tag.visible) return;
    // Hide the name as soon as its first letter would slide under the running order.
    const { tmp } = this;
    tmp.copy(this.tag.position).applyMatrix4(camera.matrixWorldInverse);
    tmp.x -= this.tag.userData.half * this.tag.scale.x;
    if (tmp.z < 0 && tmp.applyMatrix4(camera.projectionMatrix).x < ORDER * 2 - 1) this.tag.visible = false;
  }

  show3d(on: boolean): void {
    this.root.visible = this.shadow.visible = on;
  }

  update(r: Rider, input: Pick<Input, 'tuck' | 'brake'>, dt: number): void {
    const { up, fwd, right, tmp, tumble, root } = this;
    const snow = normal(r.pos.x, r.pos.z, r.pos.y);
    const n = r.grounded ? snow : { x: 0, y: 1, z: 0 };
    // Ease the up direction so takeoffs and touchdowns do not snap.
    tmp.set(n.x, n.y, n.z);
    up.lerp(tmp, up.lengthSq() === 0 ? 1 : 1 - Math.exp(-(r.grounded ? 25 : 8) * dt)).normalize();
    const f = forward(r);
    fwd.set(f.x, f.y, f.z).addScaledVector(up, -(f.x * up.x + f.y * up.y + f.z * up.z)).normalize();
    if (this.turn) fwd.applyAxisAngle(up, this.turn);
    right.crossVectors(up, fwd).normalize();
    root.quaternion.setFromRotationMatrix(this.basis.makeBasis(right, up, fwd));
    root.position.set(r.pos.x, r.pos.y, r.pos.z);
    this.lean.rotation.z = r.lean * 0.5;
    // Tipping over pushes the inside edge down, so lift until that edge rests on the snow.
    this.lean.position.y = -PIVOT + (r.grounded ? this.halfWidth * Math.abs(Math.sin(this.lean.rotation.z)) : 0);

    const move = r.air.move && r.air.move.phase !== 'recover' ? r.air.move.id : null;
    if (move !== null && MOVES[move].isSuper) {
      this.laidKind = move;
      this.show = r.air.showAngle;
      this.laid += (1 - this.laid) * (1 - Math.exp(-9 * dt));
    } else {
      this.show += (Math.round(this.show / (Math.PI * 2)) * Math.PI * 2 - this.show) * (1 - Math.exp(-16 * dt));
      this.laid -= this.laid * (1 - Math.exp(-9 * dt));
    }
    const { laid, show } = this;
    if (this.laidKind === 'helicopter') tumble.rotation.set(-laid * 1.45, show, 0, 'YXZ');
    else if (this.laidKind === 'cannonball') tumble.rotation.set(laid * 1.3, 0, show, 'XYZ');
    else tumble.rotation.set(-laid * 1.5, 0, Math.sin(show * 0.2) * 0.25 * laid, 'XYZ');
    if (r.air.flip !== 0) {
      // Flip along the direction of travel, whichever way the board points at that moment.
      tmp.set(r.vel.z, 0, -r.vel.x).normalize();
      this.flipQ.setFromAxisAngle(tmp, r.air.flip).multiply(root.quaternion);
      this.flipQ.premultiply(this.rootInv.copy(root.quaternion).invert());
      tumble.quaternion.premultiply(this.flipQ);
    }
    this.poser.update(r, input, dt);

    // A soft shadow straight below, so height over the snow is easy to read.
    const y = height(r.pos.x, r.pos.z, r.pos.y);
    this.shadow.position.set(r.pos.x, y + 0.05, r.pos.z);
    this.shadow.quaternion.setFromUnitVectors(FLAT, tmp.set(snow.x, snow.y, snow.z));
    this.shadow.scale.setScalar(1 + Math.min(1.5, Math.max(0, r.pos.y - y) * 0.08));
  }

  dispose(): void {
    this.scene.remove(this.root, this.shadow);
    if (this.tag) {
      this.scene.remove(this.tag);
      this.tag.material.map?.dispose();
      this.tag.material.dispose();
    }
    this.ch.dispose();
  }
}
