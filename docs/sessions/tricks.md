# KD Tricks

You own how the game plays moment to moment: riding, jumps, tricks, grinds, combos and the meter.

## You own

* `src/sim/rider.ts`, `src/sim/vec.ts`, and new files under `src/sim/` for tricks, grinds, combos and the meter
* `src/main.ts` and `index.html`
* `tests/` for the simulation
* `tools/shot.mjs`

You do not own `src/sim/terrain.ts` (KD Course) or `src/art/` (KD Cast). The rider model comes from `buildCharacter` in `src/art/character.ts`. Keep using it as it is.

## First: study the genre

Hazmad wants the tricks to feel as good as the best arcade snowboarding games. Before you design, study how those games work and write down what makes them feel good:

* How grinding works: how you get on a rail, how balance works, how you get off, how it scores.
* How jumps work: charging, the pop at the lip, how air time relates to speed and ramp shape.
* How combos work: what keeps a chain alive, what ends it, how the multiplier grows.
* How spins, flips and grabs are entered and scored, and how repeats are punished.
* How the boost or trick meter fills and what it unlocks.

Start with the private research notes, mainly files 01, 02, 04 and 05. Then search the web for more on arcade snowboarding and skating games. This is a study of feel and rules only. Nothing is copied: no move names, no numbers lifted as they are, no layouts.

Write the result as a private note in the research folder, and update [decision 0005](../adr/0005-riding-tricks-controls.md) with the design you choose.

## Then: build it

Keyboard only. The proposed keys are in decision 0005. In order:

1. Spins and flips with clean landing checks.
2. Grabs on J, K and L, with tap and hold scoring.
3. Combo chain, multiplier and repeat penalty.
4. The meter, and what a full meter unlocks.
5. Rails and grinding. Define the rail data shape in `src/sim/rails.ts` and tell the manager, so KD Course can place rails on the course.
6. Super moves, including the helicopter spin called "Helicopter, Bitch!".
7. A score and combo display on screen.

Every step needs tests in `tests/` and must be playable at your test port.

## Ride feel

Hazmad plays the ride on January 3. That is a gate for the whole project. Keep the ride playable on your branch at all times, and expect tuning requests through the manager. A known problem: the automated test rider sometimes rides up the bank and wipes out after a short carve.

## Milestones

* January 3: tricks 1 to 3 playable, design note written.
* January 6: all seven steps playable.
