# Racing (second job for KD Course)

Course one is built, so the KD Course session also owns racing: the rival riders and everything that turns a run down the hill into a race.

## You own

* New files under `src/race/`
* Your demo page, `race.html` with `src/race-view.ts`
* Everything you already own from the course brief

`src/main.ts` still belongs to KD Tricks. Build racing as functions and state that the game page can call, and prove it on your own page.

## Build, in order

1. **Rival riders.** Seven computer riders that race the course well, using the same rider simulation and the same inputs as the player. They pick lines, brake for bends, avoid trees and each other, take the ramps, do tricks in the air, grind rails and recover from crashes. Start from your auto rider in `src/course/pilot.ts`.
2. **Personalities.** Each of the eight cast members rides differently, following their speed, tricks and fight numbers in `src/art/cast.ts`. A skill setting makes the whole field easier or harder per event.
3. **Race state.** Countdown at the start gate, live positions from checkpoints and distance, gaps, lap of honor after the finish, and a results table.
4. **Keeping it close.** Rivals ease off or push depending on where the player is, tunable per event, and never obvious.
5. **A trick event mode.** Same course, ranked by score in place of finish time.
6. **Hooks for what comes later.** Riders must be able to bump, and a rider must be able to be held in place or knocked down by the fight system. Do not build fights. Just leave a clean way in.

Study how good arcade racers keep a pack together and make rivals feel alive. Design our own. Copy nothing.

## Milestone

* January 6: eight riders race course one from countdown to results on your demo page.
