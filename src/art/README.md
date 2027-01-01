# The riders

Every rider is one skinned mesh plus its ink outline: two draw calls and under 15,000 triangles at race quality. All eight share one skeleton, one set of poses and one face system.

## In the game

```ts
const ch = buildCharacter(CAST[i].look, CAST[i].ride); // race quality
const poser = new RiderPoser(ch); // from ride-pose.ts
parent.add(ch.root);

// Every frame, after the rider has been placed and turned:
poser.update(rider, input, dt);
```

The game places, turns and flips the rider. The poser does everything from the boots up: carving, tucking, crouching, jumps, landings, all nine trick poses, the four rail stances, crashing and getting up. Nothing else should scale or rotate `ch.body`.

For menus, the podium and close shots, use `buildCharacter(look, ride, 'close')` for the full detail model, and call `ch.update(dt)` yourself.

## Other calls

| Call | What it does |
| --- | --- |
| `hold(pose)` | Stays in a pose from `poses.ts`. `null` returns to riding |
| `play(move, speed)` | Plays one move: `punchUp`, `punchDown`, `punchLeft`, `punchRight`, `stagger`, `knockdown`, `crash`, `getUp`, `land`, `handshake`, `cheer`, `idle` and more |
| `anim.hitTime(move)` | Seconds until a punch lands, at normal speed |
| `aim(yaw)` | Turns the upper body toward an opponent, radians from straight ahead. `null` stops |
| `express(face)` | Fixes an expression. `null` lets the action decide |
| `talk(open)` | Opens the mouth, 0 to 1, while a voice line plays |
| `lookAt(x, y)` | Moves the eyes |
| `setDamage(0 to 4)` | Black eye, nosebleed, bandages, missing teeth |
| `setRage(on)` | Red face and a scream |
| `dispose()` | Frees a rider that is no longer needed |

`crash` and `knockdown` stay on the ground until `getUp` plays.

## Files

* `cast.ts`: names, lines, perks, colors
* `outfits.ts`: body shape, face, hair and clothes for each rider
* `poses.ts`: every pose, move and idle, as plain numbers
* `rig.ts`: the skeleton and how a pose lands on it
* `animator.ts`: blending between poses and moves
* `face.ts`: painted expressions and fight damage
* `model.ts`, `sculpt.ts`, `toon.ts`: mesh building and shading

Try it all on `cast.html`.
