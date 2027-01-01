// Draws one racer: the shared rider drawing, plus a name tag and how they stand before and after.

import * as THREE from 'three';
import { RiderView } from '../rider-view';
import type { Racer } from './race';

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

/** The left part of the screen the progress bar stands in, as a share of the width. */
const EDGE = 0.08;
const at = new THREE.Vector3();

/** True when no part of the tag reaches into the strip kept for the progress bar. */
function clearOfEdge(camera: THREE.Camera, tag: THREE.Sprite): boolean {
  camera.updateMatrixWorld();
  at.copy(tag.position).applyMatrix4(camera.matrixWorldInverse);
  if (at.z >= 0) return false;
  at.x -= tag.scale.x / 2;
  return at.applyMatrix4(camera.projectionMatrix).x > EDGE * 2 - 1;
}

export class Figure {
  private readonly view: RiderView;
  private readonly tag: THREE.Sprite;
  private cheered = false;

  constructor(private readonly scene: THREE.Scene, private readonly racer: Racer) {
    this.view = new RiderView(scene, racer.member);
    this.tag = nameTag(racer.member.name.split(' ')[0], racer.isPlayer ? '#ffc928' : '#ffffff');
    scene.add(this.tag);
  }

  /** waiting is true while the riders stand in the gate. */
  update(camera: THREE.Camera, dt: number, waiting = false): void {
    const s = this.racer.sim;
    const { ch } = this.view;
    // Stand ready in the gate. Once stopped after the line, show how the event went.
    const over = this.racer.finishTime !== null && Math.hypot(s.vel.x, s.vel.z) < 3;
    if (over && !this.cheered && this.racer.place <= 3) ch.play('cheer');
    this.cheered = over;
    ch.hold(waiting ? 'gate' : over ? (this.racer.place <= 3 ? 'win' : 'lose') : null);
    this.view.update(s, this.racer.lastInput, dt);
    const d = camera.position.distanceTo(this.view.root.position);
    this.tag.visible = !this.racer.isPlayer && d > 4 && d < 140;
    const k = Math.max(1, d / 16);
    this.tag.scale.set(2.4 * k, 0.6 * k, 1);
    this.tag.position.copy(this.view.root.position);
    this.tag.position.y += 2.3 + 0.3 * k;
    if (this.tag.visible) this.tag.visible = clearOfEdge(camera, this.tag);
  }

  dispose(): void {
    this.view.dispose();
    this.scene.remove(this.tag);
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}
