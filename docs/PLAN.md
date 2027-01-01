# Build plan

How Knuckle Dragger gets built in 28 days, split into parts and into separate work sessions. It follows the [decision records](adr/README.md). Dates are Central Time.

## The finish line

| Date | Milestone |
| --- | --- |
| January 3 | Riding feels good on a test slope |
| January 9 | A full race against rivals, start to finish |
| January 13 | Fights and items in the race |
| January 16 | The whole season playable with placeholder art |
| January 20 | Feature lock. Final art and audio in |
| January 23 | Content lock. Only bug fixes after this |
| January 24 | Trailer and cover done |
| **January 25** | **Submitted on itch.io** |
| January 26 to 28 | Reserve, for review feedback only |

The jam deadline is January 28 at 11:59 PM. We aim to be done three days before it.

## Rules for the work

* The core comes first, alone. Nothing else starts until riding is fun with gray boxes.
* Every part ends in something Hazmad can play. He plays it, problems get fixed, then the next part starts.
* Each part has a must have list and a nice to have list. A part that runs late loses its nice to haves, not its date.
* Sessions own separate folders, so two sessions never edit the same file.
* The main branch always builds and always runs.
* Every tool and asset is added to the [disclosures](DISCLOSURES.md) the day it arrives.

## Parts

### Part 1: Foundation (January 1)

* Must have: project setup, fast build, automated tests, a headless screenshot check, a script that makes the entry ZIP, the prompt log.

### Part 2: Ride feel (January 1 to 3)

* Must have: a long test slope, carving, speed, jumps, landings, crashes, a chase camera, a gray box rider.
* Nice to have: snow spray, board trail, speed effects.
* Gate: Hazmad says it is fun to ride with nothing else in the game.

### Part 3: Tricks and the meter (January 4 to 6)

* Must have: spins, flips, grabs, tap and hold scoring, combo chain, repeat penalty, landing check, the meter, super moves including the helicopter.
* Nice to have: rails and grinds.

### Part 4: Racing (January 7 to 9)

* Must have: the mountain cut into course sections, checkpoints, rival riders that race well, positions, finish and results, the trick event mode.
* Nice to have: shortcuts, rival rubber banding that can be tuned per event.

### Part 5: Fights and items (January 10 to 13)

* Must have: grab and defend, the four direction fight, knockdowns, bailing, midair fights, rivals that know when to bail, item boxes with the first three items.
* Nice to have: the other three items.

### Part 6: The season (January 14 to 16)

* Must have: main menu, event ladder, saving, results, achievements, the ending, settings, a first minute that teaches the controls.
* Nice to have: gamepad support, radio stations, local music files.

### Part 7: Art (January 4 to 20, alongside parts 3 to 6)

* Must have: outline and cel shading, the cast with personalities, one shared skeleton and animation set, face damage, the mountain, course props, the interface look, the logo.
* Nice to have: skis for the player, extra outfits.

### Part 8: Audio (January 6 to 20, alongside parts 3 to 6)

* Must have: layered soundtrack, menu music, riding, trick, crash, fight and item sounds, crowd and announcer stings.
* Nice to have: a voice line set for each rider.

### Part 9: Opening, podium and ending (January 17 to 20)

* Must have: the live opening sequence with hold Space to skip, the podium shot, the handshake ending.

### Part 10: Polish and entry (January 21 to 25)

* Must have: performance on an ordinary PC, testing in Chrome, Edge and Firefox on Windows, a full play through of at least 30 minutes, the trailer with one continuous 30 second take, the cover, the itch.io page, the ZIP checked against every limit, the entry form with all disclosures.

## Sessions

Each session is a separate agent with its own folder and its own brief. All of them run on the same model, Claude Opus.

| Session | Owns | Active |
| --- | --- | --- |
| Core | Riding, tricks, racing, fights, items. The simulation and the main loop | The whole jam |
| Art | Shaders, characters, animation, the mountain, props | From January 4 |
| Audio | Music system, soundtrack, sound effects | From January 6 |
| Interface | Menus, season flow, saving, achievements, settings | From January 10 |
| Tooling | Build, tests, the ZIP script, the prompt log, entry checks | Short jobs throughout |
| Trailer | The opening sequence, podium, ending, trailer capture, cover | From January 17 |

The Core session leads. It sets the interfaces the other sessions build against, and it is the only one that merges into the main branch.

## What Hazmad decides

* The ride feel gate on January 3.
* The key layout, after playing it.
* Each character, before it is modeled.
* Every music track and the final mix.
* The cut list at feature lock.
* The trailer and the cover.

## Risks

* **Ride feel takes longer than planned.** It gets the time. Parts 5 and 6 lose nice to haves first.
* **Character animation is the biggest art cost.** One skeleton, one animation set, and a small cast.
* **The entry review can bounce a build.** Submitting on January 25 leaves room to fix and resubmit.
* **Browser differences.** The headless check runs from the first day, and Windows testing starts at part 4, not at the end.
