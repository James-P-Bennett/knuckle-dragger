# 0012: Asset pipeline and quality gates

* **Date:** January 1, 2027
* **Status:** accepted

## Context

Most AI assisted games are easy to spot because nobody checked the output. The chance to stand out is quality control: every asset goes through the same gates, and a person rejects what looks or sounds generated.

## Decision

* Nothing enters the game until Hazmad has seen or heard it in the game and approved it.
* Characters share one skeleton and one set of animations. Key poses are set by hand against video reference.
* AI tools are used for raw material and reference. Final shapes, faces, mixes and lettering get human decisions.
* Lettering uses real licensed fonts. Posters and the cover are rendered from the game's own models.
* Every asset has a logged source and license before it is committed.
* Meshes, textures and audio are compressed, and the whole game has a size budget far under the jam limit so it loads fast.
* No code, data, art, sound, name or course from any existing game is used.

## Rules check

* Every AI tool and every third party asset is listed in the disclosures on the day it is added.
* License terms of each tool and asset are checked before use.

## Consequences

* Slower than accepting first results, and worth it.
* Assets with unclear licenses are rejected even when they are good.
