// Draws the items: what riders hold and wear, snowballs in the air and tow ropes. It reads the
// item field and the riders, and decides nothing.

import * as THREE from 'three';
import { toon, part } from './art/toon';
import { B } from './art/rig';
import type { RiderView } from './rider-view';
import { ITEM, ItemField, ItemKind } from './sim/items';
import type { Rider } from './sim/rider';
import { height, normal } from './sim/terrain';

const SNOW = 0xf4f8ff;
const ORANGE = 0xff6a1a;
const YELLOW = 0xffc928;
const WOOD = 0x9a6238;
const ROPE = 0xe8c98a;

const ballGeo = new THREE.IcosahedronGeometry(1, 2);
const flameGeo = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0).rotateX(-Math.PI / 2); // from the base backwards, along -z
const ropeGeo = new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2);
const barGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.7, 7).rotateZ(Math.PI / 2);
const canGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.2, 10);
const packGeo = new THREE.BoxGeometry(0.28, 0.32, 0.13);
const coilGeo = new THREE.TorusGeometry(0.17, 0.022, 5, 16);
const shadowGeo = new THREE.CircleGeometry(0.4, 16);
const FLAT = new THREE.Vector3(0, 0, 1);

/** What one rider carries and wears. */
class Worn {
  private held = new Map<ItemKind, THREE.Object3D>();
  private flames = new THREE.Group();
  private bag: THREE.Object3D;
  private snow = new THREE.Group();
  private puff = 0;

  constructor(private view: RiderView) {
    const { rig, head } = view.ch;
    const hand = rig.bones[B.handR];
    const chest = rig.bones[B.chest];
    const add = (kind: ItemKind, to: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number): void => {
      o.position.set(x, y, z);
      o.visible = false;
      to.add(o);
      this.held.set(kind, o);
    };
    const ball = part(ballGeo, SNOW, { thick: 0.16 });
    ball.scale.setScalar(0.13);
    add('snowball', hand, ball, -0.08, -0.13, 0.03);
    const can = part(canGeo, YELLOW, { thick: 0.02 });
    add('wax', hand, can, -0.07, -0.11, 0.03);
    const pack = part(packGeo, ORANGE, { thick: 0.02 });
    add('airbag', chest, pack, 0, 0.04, -0.2);
    // A few loose loops with the handle hanging from them.
    const coil = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const loop = part(coilGeo, ROPE, { thick: 0.01 });
      loop.position.set(i * 0.012, i * -0.012, i * -0.035);
      loop.rotation.set(0.08 * i, 0.1 * (i - 1), 0);
      loop.scale.y = 1.25;
      coil.add(loop);
    }
    const bar = part(barGeo, WOOD, { thick: 0.014 });
    bar.scale.setScalar(0.6);
    bar.position.y = -0.22;
    coil.add(bar);
    coil.rotation.set(0.15, 0, 0.35);
    add('rope', chest, coil, 0, 0.06, -0.17);

    // Two jets out of the tail of the base, orange with a yellow heart. They kick up and apart, and the
    // heart comes out of the end, because the camera looks at them from straight behind.
    for (const x of [-0.13, 0.13]) {
      const out = part(flameGeo, ORANGE, { unlit: true, thick: 0.05 });
      const inner = part(flameGeo, YELLOW, { unlit: true, outline: false });
      inner.scale.set(0.7, 0.7, 1.3);
      out.add(inner);
      out.position.set(x, 0.14, -0.5);
      out.rotation.set(0.5, x * -2.6, 0, 'YXZ');
      this.flames.add(out);
    }
    view.ch.root.add(this.flames);

    // A ring of fat cushions from the knees to the chin. The head and the boots stick out.
    this.bag = new THREE.Group();
    for (const [y, r] of [[0.62, 0.52], [0.98, 0.62], [1.32, 0.5]]) {
      const c = part(ballGeo, ORANGE, { thick: 0.05 });
      c.scale.set(r, 0.27, r);
      c.position.y = y;
      this.bag.add(c);
    }
    view.ch.root.add(this.bag);

    for (const [x, y, z, r] of [[0, 0.06, 0.15, 0.13], [0.1, -0.02, 0.13, 0.09], [-0.1, 0.0, 0.14, 0.1], [0.02, -0.1, 0.14, 0.08]]) {
      const s = part(ballGeo, SNOW, { thick: 0.12 });
      s.position.set(x, y, z);
      s.scale.set(r, r, r * 0.6);
      this.snow.add(s);
    }
    head.add(this.snow);
  }

  update(r: Rider, holding: ItemKind | null, t: number, dt: number): void {
    for (const [kind, o] of this.held) o.visible = kind === holding;
    this.flames.visible = r.wax > 0;
    if (r.wax > 0) {
      // They point against the way the rider goes, whichever end of the board leads.
      const out = Math.min(1, (ITEM.wax.seconds - r.wax) * 8, r.wax * 5);
      const back = Math.atan2(r.vel.x, r.vel.z) - Math.atan2(Math.sin(r.yaw), Math.cos(r.yaw)) - this.view.turn;
      this.flames.rotation.y = back;
      this.flames.children.forEach((f, i) => f.scale.set(0.15, 0.15, (1 + 0.35 * Math.sin(t * 47 + i * 2)) * 1.5 * out));
    }
    // Up with a wobble, gone in a blink.
    this.puff = r.airbag > 0 ? Math.min(1, this.puff + dt * 5) : Math.max(0, this.puff - dt * 12);
    this.bag.visible = this.puff > 0;
    const size = this.puff * (1 + 0.25 * Math.sin(Math.min(1, this.puff) * Math.PI)) * (1 + 0.03 * Math.sin(t * 9));
    // It flaps before it goes flat.
    const weak = r.airbag > 0 && r.airbag < 1.5 ? 0.88 + 0.1 * Math.sin(t * 30) : 1;
    this.bag.scale.set(size, Math.max(0.01, size * weak), size);
    this.snow.visible = r.snowed > 0;
    this.snow.scale.setScalar(Math.min(1, r.snowed * 2));
  }

  drop(): void {
    for (const o of [...this.held.values(), this.flames, this.bag, this.snow]) o.removeFromParent();
  }
}

interface Flying { ball: THREE.Mesh; shadow: THREE.Mesh }
interface Line { root: THREE.Group; rope: THREE.Mesh; bar: THREE.Mesh }

export class ItemView {
  private worn = new Map<RiderView, Worn>();
  private balls: Flying[] = [];
  private lines: Line[] = [];
  private t = 0;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {}

  /** What this rider has on them. Call it after the rider view is updated. */
  wear(view: RiderView, r: Rider, holding: ItemKind | null, dt: number): void {
    let w = this.worn.get(view);
    // Most riders never use one, so nothing is built until they do.
    if (!w) {
      if (!holding && r.wax <= 0 && r.airbag <= 0 && r.snowed <= 0) return;
      this.worn.set(view, (w = new Worn(view)));
    }
    w.update(r, holding, this.t, dt);
  }

  /** Take everything off, for a view that is about to be thrown away or given to someone else. */
  strip(view: RiderView): void {
    this.worn.get(view)?.drop();
    this.worn.delete(view);
  }

  /** Once per frame, after the riders. views are in the order of the riders the field knows. */
  draw(f: ItemField | null, views: readonly RiderView[], dt: number): void {
    this.t += dt;
    const balls = f?.balls ?? [];
    while (this.balls.length < balls.length) this.balls.push(this.newBall());
    this.balls.forEach((m, i) => {
      const b = balls[i];
      m.ball.visible = m.shadow.visible = b !== undefined;
      if (!b) return;
      m.ball.position.set(b.pos.x, b.pos.y, b.pos.z);
      m.ball.rotation.set(this.t * 9, this.t * 5, 0);
      const n = normal(b.pos.x, b.pos.z);
      m.shadow.position.set(b.pos.x, height(b.pos.x, b.pos.z) + 0.06, b.pos.z);
      m.shadow.quaternion.setFromUnitVectors(FLAT, this.a.set(n.x, n.y, n.z));
    });
    const ropes = f?.ropes ?? [];
    while (this.lines.length < ropes.length) this.lines.push(this.newLine());
    this.lines.forEach((m, i) => {
      const q = ropes[i];
      m.root.visible = q !== undefined;
      if (!q) return;
      const from = views[q.by].root.position;
      this.a.set(from.x, from.y + 1.05, from.z);
      this.b.set(q.tip.x, q.tip.y, q.tip.z);
      m.rope.position.copy(this.a).lerp(this.b, 0.5);
      m.rope.scale.set(0.035, 0.035, Math.max(0.01, this.a.distanceTo(this.b)));
      m.rope.lookAt(this.b);
      m.bar.position.copy(this.b);
      m.bar.lookAt(this.a);
    });
  }

  private newBall(): Flying {
    const ball = part(ballGeo, SNOW, { thick: 0.2 });
    ball.scale.setScalar(0.27);
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: 0x1c2f5c, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.scene.add(ball, shadow);
    return { ball, shadow };
  }

  private newLine(): Line {
    const root = new THREE.Group();
    const rope = new THREE.Mesh(ropeGeo, toon(0x2a2530));
    const bar = part(barGeo, WOOD, { thick: 0.02 });
    root.add(rope, bar);
    this.scene.add(root);
    return { root, rope, bar };
  }
}
