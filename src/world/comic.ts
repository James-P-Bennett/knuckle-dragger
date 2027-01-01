// The comic book look for a stretch of the course. Every scenery material can name a comic twin,
// and a stretch is restyled by swapping each of its pieces to the twin, so it can be switched back.

import * as THREE from 'three';
import { ComicOptions, INK_COLOR, comicShade } from '../art/toon';

const twins = new Map<THREE.Material, () => THREE.Material>();

/** Name the comic version of a material. It is only made when a stretch first asks for it. */
export function twin(plain: THREE.Material, make: () => THREE.Material): void {
  let made: THREE.Material | null = null;
  twins.set(plain, () => (made ??= make()));
}

/**
 * Riders look down the hill with the sun behind them, so the hatched side of everything faces away.
 * This lets the hatching reach further around: 0 leaves it alone, 1 hatches nearly everything.
 * It only moves the pen, since the light has been added up by this point in the shader.
 */
const wrap = (amount: number): string => `normal = normalize(normal - directionalLights[0].direction * ${amount.toFixed(2)});`;

/** Comic shading for the painted props: toon bands plus hatching that wraps around. */
export function comicPaint(gradientMap: THREE.Texture | null, o: ComicOptions, reach: number): THREE.Material {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${wrap(reach)}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `wrap${reach}`;
  return comicShade(m, o);
}

/**
 * Comic shading for a material that works out its own colors in <color_fragment>. The pen needs
 * to know where the sun is, so the base has to be a lit material, but the light does not touch the
 * colors. Reach is how far the hatching wraps, and extra is more drawing on top of the colors.
 */
export function comicUnlit(plain: THREE.MeshBasicMaterial, o: ComicOptions, reach: number, extra = ''): THREE.Material {
  const m = new THREE.MeshLambertMaterial({
    color: plain.color,
    side: plain.side,
    transparent: plain.transparent,
    opacity: plain.opacity,
    depthWrite: plain.depthWrite,
    polygonOffset: plain.polygonOffset,
    polygonOffsetFactor: plain.polygonOffsetFactor,
    polygonOffsetUnits: plain.polygonOffsetUnits,
  });
  const colors = plain.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    colors.call(plain, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight = diffuseColor.rgb;
      ${extra}
      ${wrap(reach)}
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => `unlit${reach}${extra.length}${colors.toString()}`;
  return comicShade(m, o);
}

/** A scan is an open shell. Seen from behind, its outline would be one big black wall, so it goes. */
const SHELL = `#ifdef USE_INSTANCING
        vec3 inkAt = (modelMatrix * instanceMatrix[3]).xyz;
        if (dot(mat3(modelMatrix) * instanceMatrix[2].xyz, cameraPosition - inkAt) < 0.0) transformed = vec3(0.0);
      #endif`;

/** An outline like a loaded brush: heavy, and never the same width for long. */
export function comicInk(thick: number, shell = false): THREE.Material {
  const m = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
  const t = thick.toFixed(4);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `vec3 brushAt = position;
      #ifdef USE_INSTANCING
        brushAt += instanceMatrix[3].xyz;
      #endif
      float brush = sin(brushAt.x * 2.3 + brushAt.y * 3.1) * sin(brushAt.z * 2.7 - brushAt.y * 1.9);
      vec3 transformed = position + normalize(normal) * ${t} * (2.0 + 1.3 * brush);
      ${shell ? SHELL : ''}`,
    );
  };
  m.customProgramCacheKey = () => `brush${t}${shell}`;
  m.userData.thick = thick;
  return m;
}

/** Finds every piece whose middle lies between two distances, and returns the switch for them. */
export function comicStretch(group: THREE.Object3D, from: number, to: number): (on: boolean) => void {
  const pieces: { mesh: THREE.Mesh; plain: THREE.Material; comic: () => THREE.Material }[] = [];
  const bounds = new THREE.Box3();
  group.updateWorldMatrix(true, true);
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const comic = twins.get(o.material);
    if (!comic || o.userData.moves) return;
    bounds.setFromObject(o);
    const middle = (bounds.min.z + bounds.max.z) / 2;
    if (middle >= from && middle < to) pieces.push({ mesh: o, plain: o.material, comic });
  });
  return (on) => {
    for (const p of pieces) p.mesh.material = on ? p.comic() : p.plain;
  };
}
