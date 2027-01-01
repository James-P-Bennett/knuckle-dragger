# KD Cast

You own the riders: how they look, how they move and how they show damage.

## You own

* Everything in `src/art/`
* `cast.html`, `src/cast-view.ts`, `tools/cast-shot.mjs`

The cast of eight is decided in [decision 0015](../adr/0015-the-cast.md), with lines, perks and flaws in `src/art/cast.ts`. Names and personalities are Hazmad's. Do not change them without asking.

The game calls `buildCharacter(look, ride)` and uses `root`, `body`, `setDamage` and `setRage`. Keep those working. Add to them freely.

## Where it stands

All eight riders exist as rough concept models made of rounded shapes, with flat color shading, ink outlines and four levels of face damage. They hold one stiff pose. Look at them at your test port under `/cast.html`.

Known weak spots: Bex's hair reads as a hood and her head camera is hidden. Tori has no muscle shape. Joe does not hold his poles like a hockey stick. Duke's slick hair reads as a cap. Nobody has hands, necks or expressions.

## Build, in order

1. **A skeleton.** One set of joints shared by all eight riders, with a pose system that blends between poses. Every pose must work for boards and for skis.
2. **Poses and motion:** riding, carving left and right, tuck, crouch, jump, air, three grabs, spin, landing, crash and tumble, getting up, punch in four directions, block, stagger, knocked down, start gate idle, podium win, podium loss, handshake.
3. **Faces:** a few expressions (neutral, smug, angry, shocked, hurt, grin) on top of the damage marks. Mouths that can open for talking.
4. **Finish three riders first,** to the quality Hazmad would put in a trailer: Brayden, Mabel and Joe. Fix silhouettes, add hands and detail, and give each an idle that shows who they are. Then do the other five.
5. **Speed.** Eight riders on screen at 60 frames a second. Merge shapes so each rider is only a few draw calls.

The style is a comic book look, revised by Hazmad on January 1: believable human proportions, heavy uneven ink, pen hatching and painted shading. The violence stays comic, never gory. Strong silhouettes matter more than detail. Bex's outfit is a low cut top and yoga pants, played as a loud streamer costume and nothing more.

## Milestones

* January 4: skeleton and the riding, tuck, crouch, air and crash poses on all eight.
* January 7: Brayden, Mabel and Joe finished, with all poses and expressions.
