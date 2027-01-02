# Voices

Turns a line of text and a rider into a finished clip. Every voice is designed from a written description in `riders.json`. No recording of any real person is used anywhere.

## Make a line

```
tools/voice/say serenity "screaming in rage" "Move, you freaking walnut!" --effort 1 --bleep freaking --out clip.ogg
```

It makes several takes, writes down what each one says, throws out any with wrong words, with noises that are not words, or read too slowly, and keeps the take whose effort is closest to what was asked. `--all` keeps every good take so a person can choose. The word given to `--bleep` is covered completely.

## How it works

1. **Voice.** Each rider has one designed clip in `anchors/`. VoxCPM2 acts every line in that voice, so a rider sounds like the same person calm or screaming.
2. **Chain** (`chain.py`). Pitch, low end, equalizer, hiss, two compressors, a little drive, scarf muffle, bleep, trim, level. Louder moods get less low end and more squeeze. The settings for each rider are in `riders.json`.
3. **In the game** (`src/audio/voice.ts`). `RaceTalk` watches the race and the fights and decides who speaks. `RiderVoices` picks the line and never repeats the last one. How often riders talk is set in `TALK`. The mixer adds distance, direction and the mountain echo live, so clips ship dry.

## The other commands

* `design.py bex_a` makes a new voice from its description in `riders.json` and keeps the best attempt in `anchors/`.
* `audition.py` builds the samples on the listening page, `voice.html`, from `audition.json`.
* `record.py vadim serenity` records the script in `lines.md` and writes the game's clips and `manifest.json` in `assets/voice/lines`. It keeps two takes of each line, and the game uses the first. `--redo vadim-crash-1` records that line again. `--trailer` records the short lines in `trailer.md` into `assets/voice/trailer` instead, keeping the takes closest to the length each shot needs. Those do not ship in the game.

Run each with the same wrapper `say` uses, so it stays on the right card and inside the memory limit.

## Setup

The model and its Python environment live outside the repo in `~/.local/share/kd-voice`. Set `KD_VOICE_HOME` to move them. The model is `openbmb/VoxCPM2`, 5 GB, in `models/VoxCPM2`. It needs about 10 GB of graphics memory. Checking the words uses faster-whisper with the `small.en` model. Pitch shifting uses the Rubber Band command line tool, and encoding uses FFmpeg.

## Helper tools

Licenses read from each project's own page or license file on January 1, 2027. None of these ship in the game.

| Tool | License | Used for |
| --- | --- | --- |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) with [small.en](https://huggingface.co/Systran/faster-whisper-small.en) | MIT, both | Checking the words and timing the bleeps |
| [pyloudnorm](https://github.com/csteinmetz1/pyloudnorm) | MIT | Loudness |
| [librosa](https://github.com/librosa/librosa) | ISC | Measuring pitch |
| [Python SoXR](https://github.com/dofuuz/python-soxr) | LGPL 2.1 or later | Changing sample rates |
| [Rubber Band](https://breakfastquay.com/rubberband/license.html) | GPL 2 or later | Vadim's pitch |
| [FFmpeg](https://ffmpeg.org/legal.html) | LGPL 2.1 or later, GPL as built on this machine | Equalizer, compressors, encoding |
| [python soundfile](https://github.com/bastibe/python-soundfile) | BSD 3 clause | Reading and writing audio files |

## Why this tool

Licenses read from each model's own page on January 1, 2027.

| Tool | License | Verdict |
| --- | --- | --- |
| VoxCPM2 | Apache 2.0 | Chosen for the samples. Designs a voice from words, then directs its mood line by line. 48 kHz |
| Qwen3 TTS VoiceDesign | Apache 2.0 | Fallback, runs here |
| MOSS VoiceGenerator | Apache 2.0 | Not tried. Needs 11.3 GB of downloads |
| Maya1 | Apache 2.0 | Not tried. 24 kHz output |
| Chatterbox Turbo | MIT | Not tried. Laugh and cough tags, needs a voice clip to copy |
| ZONOS3 Mini | Apache 2.0 | Not tried. New and small |
| IndexTTS 2 | Custom, free below a large revenue limit | Not tried |
| Fish Audio Drama 3 | Custom, free below $500,000 revenue, needs a credit | Far too large for this machine |
| Higgs TTS 3, Fish S2 Pro, Breeze TTS 2 | Research or noncommercial | Ruled out |
| ElevenLabs | Paid plan needed for commercial use, about $6 a month | Only if Hazmad approves |
