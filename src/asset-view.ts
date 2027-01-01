// A bench for scanned assets: the raw scan, then the same scan in the comic look, beside a rider.

import * as THREE from 'three';
import { CAST } from './art/cast';
import { buildCharacter } from './art/character';
import { inkedScan, loadScan } from './world/models';
import { SUN } from './world/snow';

const name = new URLSearchParams(location.search).get('model') ?? 'rock_face_02';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9d4ff);
const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
sun.position.set(-SUN.x, SUN.y, -SUN.z);
scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x8fa8d0, 1.25), sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xeef5ff }));
scene.add(ground);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);
const rider = buildCharacter(CAST[0].look, CAST[0].ride, 'close');
scene.add(rider.root);

let frames = 0;
loadScan(name).then((scan) => {
  const box = new THREE.Box3().setFromBufferAttribute(scan.geometry.attributes.position as THREE.BufferAttribute);
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const raw = new THREE.Mesh(scan.geometry, scan.material);
  const comic = inkedScan(scan, { scale: 3, hatch: 0.9, snow: 0.45 });
  const step = size.x * 0.56 + 0.9;
  for (const [o, side] of [[raw, -1], [comic, 1]] as const) {
    o.position.set(side * step - middle.x, -box.min.y - 0.1, -middle.z);
    scene.add(o);
  }
  rider.root.position.set(0, 0, size.z * 0.5 + 0.5);
  camera.position.set(0, size.y * 0.55, size.x * 2.5);
  camera.lookAt(0, size.y * 0.42, 0);
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    rider.update(Math.min(0.1, Math.max(0, now - last) / 1000), {});
    last = now;
    renderer.render(scene, camera);
    frames++;
  });
});
declare global {
  interface Window {
    kdAsset: { frames(): number };
  }
}
window.kdAsset = { frames: () => frames };
