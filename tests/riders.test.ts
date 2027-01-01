// Every rider, in every pose and through every move, must stay in one piece.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CAST } from '../src/art/cast';
import { buildCharacter } from '../src/art/character';
import { MOVES, POSES, type MoveName, type PoseName } from '../src/art/poses';
import { RiderPoser } from '../src/art/ride-pose';
import { ANKLE, BONES } from '../src/art/rig';
import { NO_INPUT, createRider, stepRider } from '../src/sim/rider';

const sane = (o: THREE.Object3D, name: string) => {
  o.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  for (const n of BONES) {
    o.getObjectByName(n)!.getWorldPosition(p);
    if (!Number.isFinite(p.x + p.y + p.z) || p.length() > 6) throw new Error(`${name}: ${n} is at ${p.toArray()}`);
  }
};

describe('the cast', () => {
  for (const c of CAST) {
    it(`${c.name} holds every pose and plays every move`, () => {
      const ch = buildCharacter(c.look, c.ride);
      for (const pose of Object.keys(POSES) as PoseName[]) {
        ch.hold(pose, true);
        for (let i = 0; i < 20; i++) ch.update(1 / 60);
        sane(ch.root, pose);
        // Boots stay on the board or skis.
        const gear = ch.rig.now('gearL', new THREE.Vector3(0, 0, 0).copy(ch.rig.rest.at.gearL));
        const foot = ch.rig.now('footL', ch.rig.rest.at.footL);
        expect(foot.distanceTo(gear)).toBeLessThan(ANKLE + 0.34);
      }
      ch.hold(null, true);
      for (const move of MOVES as MoveName[]) {
        ch.play(move);
        for (let i = 0; i < 60; i++) {
          ch.update(1 / 30);
          if (i % 6 === 0) sane(ch.root, move);
        }
      }
    });

    it(`${c.name} reaches the board in every grab`, () => {
      const ch = buildCharacter(c.look, c.ride);
      for (const [pose, hand] of [['snack', 'R'], ['wallet', 'L'], ['itch', 'R'], ['shoe', 'L'], ['shoe', 'R'], ['back', 'L'], ['pretzel', 'L'], ['pretzel', 'R']] as const) {
        ch.hold(pose, true);
        ch.update(1 / 60);
        const get = (k: string) => ch.anim.pose[ch.anim.channels.indexOf(`${k}${hand}` as never)];
        const spot = new THREE.Vector3(get('gx'), get('gy'), get('gz')).applyQuaternion(ch.rig.gearTurn).add(ch.rig.gearAt);
        const palm = ch.rig.now(`hand${hand}`, ch.rig.rest.handEnd[hand]);
        expect(palm.distanceTo(spot), `${pose} ${hand}`).toBeLessThan(0.16);
      }
    });

    it(`${c.name} is light enough to race`, () => {
      const ch = buildCharacter(c.look, c.ride);
      expect(ch.triangles * 2).toBeLessThan(15000); // the ink outline draws the mesh twice
      let meshes = 0;
      ch.root.traverse((o) => (meshes += (o as THREE.Mesh).isMesh ? 1 : 0));
      expect(meshes).toBe(2);
    });
  }

  it('follows the simulation through a jump and a crash', () => {
    const ch = buildCharacter(CAST[0].look, CAST[0].ride);
    const poser = new RiderPoser(ch);
    const r = createRider();
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 30; i++) {
      const input = { ...NO_INPUT, tuck: r.grounded, jump: i % 90 < 50, trick: r.grounded ? 0 : 1, steer: i > 1000 ? 1 : 0 };
      stepRider(r, input, 1 / 60);
      r.events.length = 0;
      poser.update(r, input, 1 / 60);
      if (ch.anim.move) seen.add(ch.anim.move);
      if (i % 30 === 0) sane(ch.root, `step ${i}`);
    }
    expect(seen.has('jump')).toBe(true);
  });
});
