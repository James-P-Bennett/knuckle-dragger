# 0003: Browser game on Three.js

* **Date:** January 1, 2027
* **Status:** accepted

## Context

The jam takes Windows or browser games. Development happens on Linux, the game has to run for streamers on Windows, and there are 28 days. What decides the outcome is how fast a change can be made, run and checked, many times a day, mostly by an AI coding agent.

Before the start we compared engines on this machine with generic test scenes. A Three.js scene built in under a second, reloaded a code change in under a second and ran headless for automated checks. Unreal could not build a Windows game from Linux and would have fought the entry size limit. Godot was the runner up.

## Decision

* The game is a browser game written in TypeScript on Three.js, built with Vite.
* It renders with WebGL 2 so it runs in Chrome, Edge and Firefox on an ordinary Windows PC.
* The rider and the snow are our own simulation on a fixed time step. A physics library is added only if something needs it.
* There is no server. Progress saves in the browser.
* Every part is checked two ways: automated tests of the simulation, and a headless browser run that loads the game and takes a screenshot.

## Rules check

* Browser games are allowed, and one build serves Windows and everything else.
* Three.js, Vite and TypeScript are open source general tools, which may be reused with disclosure.
* No server means no collection of personal information.

## Consequences

* No engine editor. Levels and tuning live in code and data files, which suits an agent and costs some visual tooling.
* Everything has to load fast and fit in browser memory, so art and audio get size budgets from the first day.
* We build our own rider physics, which is the riskiest part and therefore the first part.
