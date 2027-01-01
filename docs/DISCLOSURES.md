# Disclosures

The jam requires every entry to list its AI tools, third party assets and reused work. This is the running log, updated as things are added.

## AI tools

* **Claude Code** by Anthropic: research, tool tests and documentation before the start. From January 1 it writes the code, directed and reviewed by me. It runs on Claude Opus and Claude Mythos models.
* **VoxCPM2** by OpenBMB ([model](https://huggingface.co/openbmb/VoxCPM2), [code](https://github.com/OpenBMB/VoxCPM)), Apache 2.0 license, run on my own PC. Added January 1. Used to design original rider voices from written descriptions and to act their lines. No recording of any real person goes into it.

## Open source libraries and tools

General tools, none made for this game.

* **Three.js** (MIT): rendering
* **Vite** (MIT): build and dev server
* **TypeScript** (Apache 2.0): language
* **Vitest** (MIT): tests
* **Playwright** (Apache 2.0): automated browser checks
* **FFmpeg** with libopus: compresses sound files during the build. It does not ship with the game. Added January 1.
* **Blender** (GPL): cuts down and exports models. It does not ship with the game. Added January 1.
* **ImageMagick**: converts textures. It does not ship with the game. Added January 1.

Voice tools, used on my own PC to make and check the rider voices. None of their code ships with the game, only the finished clips. Added January 1.

* **[faster-whisper](https://github.com/SYSTRAN/faster-whisper)** (MIT) with the **[Whisper small.en](https://huggingface.co/Systran/faster-whisper-small.en)** model (MIT): checks that each clip says the right words and times the bleeps
* **[pyloudnorm](https://github.com/csteinmetz1/pyloudnorm)** (MIT): loudness
* **[librosa](https://github.com/librosa/librosa)** (ISC): measures pitch
* **[Python SoXR](https://github.com/dofuuz/python-soxr)** (LGPL 2.1 or later): sample rates
* **[Rubber Band](https://breakfastquay.com/rubberband/license.html)** command line tool (GPL 2 or later): pitch
* **[python soundfile](https://github.com/bastibe/python-soundfile)** (BSD 3 clause): reads and writes audio files
* **[PyTorch](https://github.com/pytorch/pytorch)** and **[NumPy](https://github.com/numpy/numpy)** (BSD style): run the models

## Third party assets

Scanned models from [Poly Haven](https://polyhaven.com), all under CC0 1.0 (public domain). Added January 1. Each was cut down in Blender and drawn under the game's own ink and color.

* [Rock Face 01](https://polyhaven.com/a/rock_face_01) by Dario Barresi: cliff walls
* [Rock Face 02](https://polyhaven.com/a/rock_face_02) by Dario Barresi and Rico Cilliers: cliff walls
* [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02) by Dario Barresi and Rico Cilliers: cliff walls
* [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03) by Jenelle van Heerden and Dario Barresi: boulders
* [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) by Jenelle van Heerden and Rico Cilliers: fallen trees

Fonts, all under the SIL Open Font License 1.1, files unmodified, license texts shipped with the game. Added January 1.

* [Knewave](https://fonts.google.com/specimen/Knewave) by Tyler Finck: place, trick names, callouts
* [Barlow Condensed ExtraBold](https://fonts.google.com/specimen/Barlow+Condensed) by The Barlow Project Authors: numbers, menus, help
* [Patrick Hand SC](https://fonts.google.com/specimen/Patrick+Hand+SC) by The Patrick Hand Authors: balloons, captions

Sound recordings from [Freesound](https://freesound.org), all under CC0, are being auditioned. The ones that end up in the game will be listed here with their authors.

## Reused work

None yet.

## Work done before the jam started

Listed here so there is no question about what existed before January 1, 2027.

* **December 30, 2026:** general research on arcade snowboarding games and on engines and tools, kept as private notes. The notes include a suggested generic build order for a snowboarding game. They were written before I chose to enter this jam.
* **December 30, 2026:** installed Unreal Engine 5.9 and compiled an empty test project with no gameplay. It is not used and is not in this repo.
* **December 31, 2026:** timed a generic Three.js scene of spinning cubes to compare tools. It is not part of the game.
* **December 31, 2026:** research on art and audio tools, a study of how the SSX games handle trick input, and broad idea talk about what the game could be.
* **December 31, 2026:** this repo, its README and the pages in this folder.

No game code, design document, art, audio or level for this game existed before the start.
