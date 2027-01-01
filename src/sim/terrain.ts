// The snow under the riders. Downhill is +z, up is +y. Everything here is a pure function of
// position, so the simulation, the renderer and the tests all agree on where the snow is.
//
// The shape comes from course data in src/course. This file is the doorway the rest of the game
// uses, and it always answers for the course that is loaded.

import { FIRST_CHAIR } from '../course/first-chair';
import { Checkpoint, Solid, StartSlot, Terrain, Tree, buildTerrain, rng } from '../course/build';
import type { Course, Kicker } from '../course/format';
import type { Rail } from './rails';
import type { V3 } from './vec';

export { rng };
export type { Checkpoint, Kicker, Rail, Solid, StartSlot, Terrain, Tree };

/** Half the width of the widest course, banks included. Riders never get past 1.25 times this. */
export const HALF_WIDTH = 55;

/** Every course in the game, by id. */
export const COURSES: Record<string, Course> = { [FIRST_CHAIR.id]: FIRST_CHAIR };

export let TERRAIN: Terrain = buildTerrain(FIRST_CHAIR);
export let COURSE_LENGTH = TERRAIN.course.length;
export let RUNOUT = TERRAIN.course.runout;
export let KICKERS: Kicker[] = TERRAIN.kickers;
export let TREES: Tree[] = TERRAIN.trees;
export let CHECKPOINTS: Checkpoint[] = TERRAIN.checkpoints;
export let START_SLOTS: StartSlot[] = TERRAIN.startSlots;
export let RAILS: Rail[] = TERRAIN.rails;

/**
 * Switch to another course. Scenery built for the old one has to be built again,
 * and the new RAILS have to be handed to setRails in rails.ts.
 */
export function loadCourse(course: Course): Terrain {
  TERRAIN = buildTerrain(course);
  COURSE_LENGTH = course.length;
  RUNOUT = course.runout;
  KICKERS = TERRAIN.kickers;
  TREES = TERRAIN.trees;
  CHECKPOINTS = TERRAIN.checkpoints;
  START_SLOTS = TERRAIN.startSlots;
  RAILS = TERRAIN.rails;
  return TERRAIN;
}

/** The course winds left and right. This is the x of its center line at a given z. */
export function centerX(z: number): number {
  return TERRAIN.centerX(z);
}

/** Groomed snow on each side of the center line at a given z. */
export function halfWidthAt(z: number): number {
  return TERRAIN.halfWidth(z);
}

export function height(x: number, z: number): number {
  return TERRAIN.height(x, z);
}

export function normal(x: number, z: number): V3 {
  return TERRAIN.normal(x, z);
}

/** Everything solid near a given z: trees, rocks and lift towers. */
export function treesNear(z: number): Solid[] {
  return TERRAIN.solidsNear(z);
}

/** Every rail close enough to z to matter to a rider there. */
export function railsNear(z: number): Rail[] {
  return TERRAIN.railsNear(z);
}
