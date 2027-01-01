# KD Course

You own the mountain: the first course, how courses are made, and everything a rider sees around them.

## You own

* `src/sim/terrain.ts` and new files under `src/course/` and `src/world/`
* Your demo page, `course.html` with `src/course-view.ts`

`src/sim/rider.ts` reads the terrain through `height`, `normal`, `centerX`, `treesNear` and the constants exported from `terrain.ts`. Keep those working. If you need to change their shape, ask the manager first, because KD Tricks depends on them. The game's `src/main.ts` belongs to KD Tricks. Put drawing code in `src/world/` as functions that add things to a scene, so the manager can plug them into the game.

## The goal

One great course first. Hazmad's direction:

* The first peak is the basic one. A clean, readable run with nothing strange happening, so a new player learns the game on it.
* One stretch of light fog to ride through, as the only weather.
* If there is time later, a second course that is harder, built around an avalanche. Do not start it. Just make sure the course system could hold more than one course.

## Build, in order

1. A course format. A course is data: the center line, width, slope, banks, jumps, rails, trees, rocks, fog zones, checkpoints, start and finish. The terrain functions read it.
2. Course one, blocked out. About two to three minutes top to bottom at race speed. It needs rhythm: a fast open start, a turny tree section, a jump line, the fog stretch, a rail garden, a big final jump into the finish.
3. Checkpoints and a start gate and finish area wide enough for eight riders.
4. Rails placed on the course. KD Tricks defines the rail data shape. Ask the manager for it.
5. The look: snow shading that matches the flat color and ink outline style in `src/art/toon.ts`, trees, rocks, fences, banners, lift towers, a skyline of peaks, and the fog.
6. Speed. The course must hold 60 frames a second with eight riders on an ordinary PC.

Study real ski runs and how good arcade racing courses build rhythm. Design our own course. Never copy a course from any game.

## Milestones

* January 4: course format working, course one blocked out and rideable.
* January 7: course one complete with rails, checkpoints, fog and scenery.
