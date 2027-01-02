// The rider on a fight poster: the real cast model in its own small drawing, so the face moves
// and can show damage. It only draws while a poster is on screen.

import * as THREE from 'three';
import type { CastMember } from '../art/cast';
import { type Character, buildCharacter } from '../art/character';
import { calm } from './settings';

const FOV = 24;
/** How long a new rider faces front and talks before their idle move starts, in seconds. */
const HELLO = 1.5;
const head = new THREE.Vector3();

export class PosterRider {
  readonly el = document.createElement('canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30);
  private built = new Map<string, Character>();
  private on: Character | null = null;
  private member: CastMember | null = null;
  private running = false;
  private last = 0;
  private age = 0; // seconds since this rider came up
  private top = 2;

  /** Where the rider stands across the picture, 0 left to 1 right. */
  constructor(private across = 0.5) {
    this.el.className = 'kd-rider';
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xa8b8e0, 1.15));
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.7);
    sun.position.set(-0.7, 1, 0.9);
    this.scene.add(sun);
  }

  show(c: CastMember): void {
    if (c !== this.member) {
      this.member = c;
      if (this.on) this.on.root.visible = false;
      this.on = null; // built on the next frame, so a menu that only flashes by costs nothing
    }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  hide(): void {
    this.running = false;
  }

  private stand(c: CastMember): void {
    let ch = this.built.get(c.id);
    if (!ch) {
      ch = buildCharacter(c.look, c.ride, 'close');
      this.scene.add(ch.root);
      this.built.set(c.id, ch);
    }
    ch.root.visible = true;
    ch.root.rotation.y = c.ride === 'board' ? 0.25 : 0.1;
    ch.stop();
    ch.hold('gate', true);
    for (let i = 0; i < 30; i++) ch.update(1 / 60, {});
    ch.root.updateMatrixWorld(true);
    this.top = ch.head.getWorldPosition(head).y + 0.3 * c.look.head;
    this.on = ch;
    this.age = 0;
  }

  private frame = (now: number): void => {
    if (!this.running || !this.member) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.on) this.stand(this.member);
    const ch = this.on!;
    const resized = this.fit();
    // With less motion the rider holds still, and a picture that holds still is drawn once.
    if (calm() && this.age > 0 && !resized) return;
    this.age += dt || 0.001;
    if (!calm()) {
      // The mouth moves while the balloon is new.
      if (this.age >= HELLO && this.age - dt < HELLO) ch.play('idle');
      ch.talk(this.age < HELLO ? Math.abs(Math.sin(this.age * 13)) * (0.55 + 0.45 * Math.sin(this.age * 5)) : 0);
      ch.update(dt, {});
    }
    // From the knees to just over the hat.
    const tall = this.top * 0.8;
    const d = tall / 2 / Math.tan((FOV * Math.PI) / 360);
    const x = (0.5 - this.across) * tall * this.camera.aspect;
    this.camera.position.set(x, this.top * 0.68, d);
    this.camera.lookAt(x, this.top * 0.68, 0);
    this.renderer!.render(this.scene, this.camera);
  };

  /** Match the drawing to its size on the page. True when it changed. */
  private fit(): boolean {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = Math.round(this.el.clientWidth * dpr);
    const h = Math.round(this.el.clientHeight * dpr);
    if (this.renderer && this.el.width === w && this.el.height === h) return false;
    this.renderer ??= new THREE.WebGLRenderer({ canvas: this.el, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    return true;
  }
}
