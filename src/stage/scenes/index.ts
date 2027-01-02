import type { StageScene } from '../scene';
import { COLD_OPEN } from './cold-open';
import { GATE } from './gate';
import { PODIUM_SCENE } from './podium';
import { CABLE, RAMPS } from './scrap-yard';

/** Every staged scene, by id. */
export const SCENES: Record<string, StageScene> = Object.fromEntries([COLD_OPEN, GATE, RAMPS, CABLE, PODIUM_SCENE].map((s) => [s.id, s]));
