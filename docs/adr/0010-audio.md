# 0010: Our own soundtrack first, radio as an option

* **Date:** January 1, 2027
* **Status:** accepted

## Context

Music carried the feel of the arcade snowboarding games of the early 2000s: breakbeat energy that built with the run and dropped out on a crash. Generic music generated in one pass sounds like what it is. Separately, letting players bring their own music is popular, and internet radio is the one outside source that can work in a browser game without breaking a service's terms.

## Decision

* The game ships with its own soundtrack, and it is the default.
* Music is built as layers on one tempo. Layers come in as a run goes well and drop out on a crash.
* Menus share one continuous piece that shifts as the player moves between screens.
* A person picks the hooks and judges every mix. AI tools may supply raw parts, never a finished track.
* Radio: a short list of chosen internet stations can be switched on in the menu. It is off by default and labeled as not safe for streaming. Only stations whose terms allow it are listed.
* Playing local music files is a nice to have.

## Rules check

* We hold rights to everything that ships in the game.
* Radio is off by default, plays from the station's own stream and is disclosed on the entry as the game's only network use. The game collects nothing.
* Every audio tool and source is logged in the disclosures.

## Consequences

* Layered music is more work than a playlist and needs an audio mixer in the game.
* Radio can be cut without touching anything else.
