# KD Interface

You own everything on screen that is not the mountain or the riders: the display during a run, the gate, menus, crash and finish moments, results and podium screens.

## You own

* `src/hud.ts` and `src/race-hud.ts`, handed over from KD Tricks
* New files under `src/ui/`, and `assets/fonts/`
* Your demo page, `ui.html` with `src/ui-view.ts`

`src/main.ts` and `index.html` still belong to KD Tricks. Build the interface as functions and objects the game page calls, keep the calls it makes today working, and ask the manager when the game page needs a change.

## The direction

Hazmad chose the look from three mockups: **ski bum fight card**. Everything on screen is something a battered ski bum would own, drawn in the game's ink: lift tickets, athletic tape, stickers, fight posters, a clinic form.

Read these private notes first. They are the design:

* `~/Documents/GitHub/knuckle-dragger/research/13-interface-study.md`
* The mockups beside it: `13-mockup-run-a.png` is the approved run screen, `13-mockup-run-abc.png` shows the two styles he turned down, and `13-mockup-results.png` is a first idea for results

KD Research wrote that study and drew the mockups. Ask it questions directly, and have it review your screens.

## Build, in order

1. **Fonts.** Knewave for big lettering, Barlow Condensed ExtraBold for numbers and menus, Patrick Hand SC for balloons and captions. All are under the SIL Open Font License. Ship the font files and their license texts inside the game, never loaded from the web. Send the manager each font's link and license for the disclosures.
2. **The run screen,** matching the approved mockup: place very large with the gap under it, time or score top right, speed bottom left, held item bottom right, the running order as small rider faces down the left edge, the trick name and points low in the middle with a burning fuse for the chain clock, and the meter as athletic tape winding down a forearm to a fist. The middle of the screen stays empty.
3. **Callouts,** one at a time by rank, slamming in and tearing away.
4. **Help** that teaches one key when it is first needed, with the full list on pause only.
5. **Stop there for Hazmad's verdict.** Then the gate and rider select, event intro, crash panel, finish, results as a clinic form, and podium.

Rules from the study: small text sits flat and is never tilted or outlined, no see through gray boxes, no rounded boxes, red only for bad news, no looping motion during a run, and a reduced motion setting.

It must stay readable at 1280 by 720 and cost almost nothing per frame.

## Milestone

* The run screen, callouts and help working in a real race on your demo page, then his verdict.
