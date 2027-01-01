# Build plan

How Knuckle Dragger gets built in 28 days, split into parts and into separate work sessions. It follows the [decision records](adr/README.md). Dates are Central Time.

## The finish line

| Date | Milestone |
| --- | --- |
| January 3 | Riding feels good. First voice and sound samples |
| January 6 | Tricks, grinds, combos and the meter. Three riders animated. Course one blocked out |
| January 9 | A full race against rivals on course one, with sound |
| January 12 | Fights and items in the race |
| **January 14** | **The whole game playable start to finish** |
| January 15 to 21 | Open time: refining, and anything new Hazmad wants. A second, harder avalanche course is first in line |
| January 22 | Content lock. Only bug fixes after this |
| January 23 | Trailer and cover done |
| **January 24** | **Submitted on itch.io** |
| January 25 to 28 | Reserve, for review feedback only |

The jam deadline is January 28 at 11:59 PM. The game is complete two weeks before that. One week is open for new ideas and polish, and the rest is reserve.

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

### Part 3: Tricks and the meter (January 1 to 6)

* Must have: spins, flips, grabs, tap and hold scoring, combo chain, repeat penalty, landing check, the meter, super moves including the helicopter.
* Must have as of January 1: rails and grinds.

### Part 4: Racing (January 6 to 9)

* Must have: the mountain cut into course sections, checkpoints, rival riders that race well, positions, finish and results, the trick event mode.
* Nice to have: shortcuts, rival rubber banding that can be tuned per event.

### Part 5: Fights and items (January 9 to 12)

* Must have: grab and defend, the four direction fight, knockdowns, bailing, midair fights, rivals that know when to bail, item boxes with the first three items.
* Nice to have: the other three items.

### Part 6: The season (January 10 to 14)

* Must have: main menu, event ladder, saving, results, achievements, the ending, settings, a first minute that teaches the controls.
* Nice to have: gamepad support, radio stations, local music files.

### Part 7: Art (January 1 to 14, alongside parts 3 to 6)

* Must have: outline and cel shading, the cast with personalities, one shared skeleton and animation set, face damage, the mountain, course props, the interface look, the logo.
* Nice to have: skis for the player, extra outfits.

### Part 8: Audio (January 1 to 14, alongside parts 3 to 6)

* Must have: layered soundtrack, menu music, riding, trick, crash, fight and item sounds, crowd and announcer stings.
* Must have as of January 1: an acted voice line set for each rider, with real sound engineering.

### Part 9: Opening, podium and ending (January 10 to 14)

* Must have: the live opening sequence with hold Space to skip, the podium shot, the handshake ending.

### Part 10: Polish and entry (January 15 to 24)

* Must have: performance on an ordinary PC, testing in Chrome, Edge and Firefox on Windows, a full play through of at least 30 minutes (the rule asks for 15), a trailer of 59 seconds at most with at least 30 seconds of unedited play by a person, the cover, the itch.io page, the ZIP checked against every limit, the entry form with all disclosures.

## Sessions

The work is split across separate Claude sessions that run at the same time, each with its own copy of the code, its own branch and its own brief. All of them run on Claude Opus. The rules they share and their briefs are in [docs/sessions](sessions/README.md).

| Session | Owns | Active |
| --- | --- | --- |
| Manager | The plan, merging into the main branch, the rules, questions for Hazmad | The whole jam |
| KD Tricks | Riding, jumps, tricks, grinds, combos, the meter, the main loop | From January 1 |
| KD Course | The course format, course one, scenery, fog | From January 1 |
| KD Cast | The eight riders, skeleton, animation, faces | From January 1 |
| KD Voice | Acted voices and the voice engineering chain | From January 1 |
| KD Sound | The mixer, riding sound, effects, the world | From January 1 |
| Later | Racing and rivals, fights and items, menus and season, opening and trailer | As the first sessions finish and free up |

Hazmad talks to the manager. The other sessions report to the manager and send their questions there. The manager passes questions to Hazmad as short multiple choice questions he can answer from his phone.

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
