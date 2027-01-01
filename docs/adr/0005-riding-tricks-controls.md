# 0005: Riding, tricks and keyboard controls

* **Date:** January 1, 2027
* **Status:** accepted for the goals, proposed for the key layout

## Context

The game lives or dies on how riding feels in the first ten seconds. Arcade snowboarding games reward speed, big air and chained tricks, and the best players in that genre tap inputs quickly to fit more tricks into one jump. Streamers will try the game on a keyboard with no setup.

## Decision

* Keyboard only. The mouse is never needed. A gamepad is a nice to have.
* Proposed layout: A and D steer, W tucks for speed, S brakes, Space crouches and jumps, J K L are trick keys, E uses an item, Shift bails out of a fight.
* In the air, A and D spin, W and S flip, and the trick keys alone or together with a direction give the grabs.
* A tap does a quick trick. A hold scores more the longer it is held. Letting go too late before landing is a crash.
* Repeating the same trick pays less each time, so variety wins.
* Tricks and knockdowns fill a meter. A full meter unlocks super moves.
* One super move is a flat spin called "Helicopter, Bitch!".
* All timings and values are ours, found by playtesting.

## Rules check

* Our own system. We studied how the genre works and copy no code, data, names or animations from any game.
* Controls will be listed on the entry and shown in game.

## Consequences

* A fixed key layout has to be taught in the first minute without a wall of text.
* Trick variety needs many animations, which is the largest art cost in the game.
* The layout stays proposed until it has been played.
