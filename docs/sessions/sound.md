# KD Sound

You own everything the player hears except the voices: the sound of riding, the hits, the world, the interface, and the mixer all of it plays through.

## You own

* `src/audio/` except `voice.ts`
* `tools/sound/`, `assets/sfx/`
* Your demo page, `sound.html` with `src/sound-view.ts`

KD Voice owns the voice clips. They play through your mixer. Agree on that small interface through the manager.

## The bar

Proper sound design, not stock beeps. The sound of a board or skis on snow is the most important sound in the game, because the player hears it every second. It must change with what the rider is doing.

## Build, in order

1. **The mixer.** Web Audio, with separate volume for music, effects, voice and world. Voices and big moments duck the music. Sounds are placed left and right by where they happen. It must start cleanly after the first key press, since browsers block sound before that.
2. **Riding.** A layered, looping surface sound driven live by speed, edge angle, braking and surface: packed snow, powder, ice. Skis and boards sound different. Add wind that rises with speed, and the silence and rush of being in the air.
3. **Events:** jump pop, landings from soft to brutal, crashes and tumbles, rail grinds, punches, blocks, knockouts, grabs, item pickups and each item, checkpoints, countdown, finish, the broadcast bleep, crowd reactions.
4. **The world:** wind in trees, distant lift machinery, the fog stretch going quiet and close.
5. **Interface sounds** for menus.
6. **A hook for music.** Hazmad approves every music track himself, so do not write the soundtrack yet. Build the music player with layers that can rise with speed and combos, and test it with a placeholder.

Sources, best first: sounds you synthesize or build yourself, then recordings with a CC0 license. Every sound gets a line in a source list with where it came from and its license. Anything unclear is rejected. Read private research note 07 first.

Keep files small and the whole sound set light, so the game loads fast.

## Milestones

* January 3: mixer and the riding sound working on the demo page.
* January 6: events and world sounds in, ready to plug into the game.
