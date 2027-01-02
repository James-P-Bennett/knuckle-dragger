import type { StageScene } from '../scene';
import { COLD_OPEN } from './cold-open';

/** Every staged scene, by id. */
export const SCENES: Record<string, StageScene> = { [COLD_OPEN.id]: COLD_OPEN };
