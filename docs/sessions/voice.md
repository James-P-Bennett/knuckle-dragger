# KD Voice

You own the voices. Every rider talks, and it has to sound like a person, not like a narrator reading a script.

## You own

* `tools/voice/`, `assets/voice/`, `src/audio/voice.ts`
* Your demo page, `voice.html` with `src/voice-view.ts`

KD Sound owns the mixer and everything else under `src/audio/`. Your voice clips play through its mixer. Agree on that small interface through the manager.

## The problem

There are no voice actors. Hazmad's bar: realistic, acted voices with real sound engineering. A flat text to speech voice is a failure. Each of the eight riders needs a voice that fits them, with lines that are shouted, muttered, laughed and panicked, as they would be on a mountain at speed.

The riders, their lines and personalities are in `src/art/cast.ts` and [decision 0015](../adr/0015-the-cast.md). Some needs to plan for: Vadim has a thick Russian accent. Serenity flips from calm to screaming. Mabel is 71. Brayden sounds young and bratty. All swearing gets a long broadcast bleep over it.

## Build, in order

1. **Research the options and report.** Find the most natural and expressive speech tools available today. Prefer ones that run on this machine on the Radeon RX 9060 XT with 16 GB, through `on-amd`. For each: how real it sounds, how much acting control it gives, accents, license terms for a free game that may win prize money, and cost. Paid services are allowed only if Hazmad approves, so bring him a clear choice.
2. **Prove it with samples.** Three riders, three lines each, in different moods. Hazmad listens and decides. Send the manager the file paths.
3. **The engineering chain.** Scripted and repeatable: clean up, level, equalize, compress, then place the voice in the world with distance, wind, a helmet or scarf muffle where it fits, and effort sounds such as grunts and breaths. Add the bleep tool. One command turns a line of text and a rider into a finished clip.
4. **The line list.** Write the full script with the manager: start gate lines, passing, getting passed, landing a trick, starting a fight, hits taken, knockouts, crashes, win and loss. Several takes of each so they do not repeat.
5. **Delivery.** Small compressed files, a manifest the game reads, and a player in `src/audio/voice.ts` that picks a line for an event and never repeats the last one.

Never imitate a real person's voice or a character from any show or game. Every tool is disclosed.

## Milestones

* January 3: research report and first samples for Hazmad.
* January 6: the full chain working for three riders.
