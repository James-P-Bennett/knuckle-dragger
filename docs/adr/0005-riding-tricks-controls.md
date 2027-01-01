# 0005: Riding, tricks and keyboard controls

* **Date:** January 1, 2027
* **Status:** accepted for the goals, proposed for the key layout and all values until Hazmad has played them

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

## The trick design

**Keys**

| Key | On the snow | In the air | On a rail |
| --- | --- | --- | --- |
| A D | Steer | Spin | Balance |
| W S | Tuck, brake | Front flip, backflip | |
| Space | Hold to crouch, release to jump | | Hold and release to jump off |
| J K L | | Grabs, alone or in pairs | Nose press, slide across, tail press |
| I | | Super move when the meter is lit, with W or S for the other two | |

* **Jumps.** A longer crouch jumps higher. Letting go right at the lip gives extra height, and a hair late still counts. A direction held at the jump winds up a faster spin or flip. Jumping again right after a landing is weaker.
* **Spins and flips.** A tap always finishes one half spin or one whole flip. A hold keeps turning. A tuck held since the run up never turns into a flip.
* **Grabs.** Six of them, from J, K, L and pairs. A tap pays the starting points and a hold adds more each second. Pairs replace the earlier idea of adding a direction, because directions already spin and flip.
* **Landing.** Perfect pays extra. Sketchy pays half and costs speed. Too far off, or still holding a grab, is a crash. Landing backward is fine.
* **Variety.** Different kinds of trick in one air add a bonus. A trick landed again within the last eight pays less each time.
* **Chain.** Landed tricks go into a pot with a multiplier that grows with each fresh trick. The pot pays out after a short moment on the snow with no new trick. The clock stops in the air and on rails. A crash loses the whole pot and never the score already paid. Hazmad's call.
* **Speed.** Landed tricks give a push of speed, so tricking well is also racing well.
* **Meter.** Landed tricks fill it. Full, it is lit for a while: less drag and super moves. A landed super move keeps it lit longer. A crash puts it out.
* **Super moves.** "Helicopter, Bitch!", "Insurance Claim" and "Power Nap".
* **Rails.** Ride or land close to one, roughly in line, and the rider locks on. A centered catch starts balanced. Long rails get harder to hold, and so do slides and presses, which pay more. Leaning too far is a crash.

The values live in `TUNE`, `TRICK`, `COMBO` and `GRIND` in `src/sim/`.

## Rules check

* Our own system. We studied how the genre works and copy no code, data, names or animations from any game.
* Controls will be listed on the entry and shown in game.

## Consequences

* A fixed key layout has to be taught in the first minute without a wall of text.
* Trick variety needs many animations, which is the largest art cost in the game. Pairs of keys can blend two of the three grab poses.
* The layout stays proposed until it has been played.
