import type { StageScene } from '../scene';
import { COLD_OPEN } from './cold-open';
import { GATE } from './gate';

/** Every staged scene, by id. */
export const SCENES: Record<string, StageScene> = Object.fromEntries([COLD_OPEN, GATE].map((s) => [s.id, s]));
