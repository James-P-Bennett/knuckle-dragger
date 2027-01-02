"""Record the approved script for the riders named, and write the game's clips and manifest.

  record.py vadim serenity                 records what is missing, then rebuilds the clips
  record.py vadim --redo vadim-crash-1     throws those takes out and records new ones
  record.py duke --trailer                 records trailer.md instead, into assets/voice/trailer

The two best takes of each line are kept. The game uses the first. Raw takes stay outside the repo.
"""
import argparse
import json
from collections import Counter
from pathlib import Path
import sys

import soundfile as sf

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import chain
import script

a = argparse.ArgumentParser()
a.add_argument("riders", nargs="+")
a.add_argument("--redo", nargs="*", default=[])
a.add_argument("--trailer", action="store_true")
o = a.parse_args()

KIND = "trailer" if o.trailer else "lines"  # the game ships only what is in lines
OUT = HERE.parents[1] / "assets/voice" / KIND
TAKES = Path.home() / ".local/share/kd-voice/takes" / KIND
OUT.mkdir(parents=True, exist_ok=True)
TAKES.mkdir(parents=True, exist_ok=True)

path = OUT / "manifest.json"
manifest = json.loads(path.read_text()) if path.exists() else {}
studio, count, missing = None, Counter(), []
for r in o.riders:
    manifest[r] = {}
for l in script.read(script.TRAILER) if o.trailer else script.read():
    if l["rider"] not in o.riders:
        continue
    key = f"{l['rider']}-{l['event']}"
    count[key] += 1
    name = f"{key}-{count[key]}"
    note = TAKES / f"{name}.json"
    old = json.loads(note.read_text()) if note.exists() else {}
    same = all(old.get(k) == l[k] for k in ("text", "act", "effort"))
    if name in o.redo or not same:
        if studio is None:
            from studio import Studio
            studio = Studio()
        print(f"== {name}: {l['text']}", flush=True)
        good, seed = [], old.get("seed", 0) + 1 if same else 1  # a redo never gets the same takes back
        for _ in range(3):
            good += [t for t in studio.line(l["rider"], l["act"], l["text"], l["effort"], l["bleep"], 6, seed) if t.good]
            seed += 6
            if len(good) >= 2:
                break
        if not good:
            print(f"!! {name}: no clean take", flush=True)
            missing.append(name)
            continue
        if l["seconds"]:  # closest to the length of the shot first
            good.sort(key=lambda t: abs(len(chain.trim(t.audio)) / chain.RATE - l["seconds"]))
        for i, t in enumerate(good[:2]):
            sf.write(TAKES / f"{name}-{'ab'[i]}.wav", t.audio, chain.RATE, subtype="FLOAT")
        old = {k: l[k] for k in ("text", "act", "effort")} | dict(seed=seed - 1, cover=[t.cover for t in good[:2]])
        note.write_text(json.dumps(old))
    row = dict(file=name, text=l["show"])
    for i, cover in enumerate(old["cover"]):
        x, _ = sf.read(TAKES / f"{name}-{'ab'[i]}.wav", dtype="float32")
        clip = name + ("-b" if i else "")
        chain.save(chain.finish(x, chain.RATE, l["rider"], l["effort"], cover), OUT / f"{clip}.ogg")
        if i:
            row["other"] = clip
    manifest[l["rider"]].setdefault(l["event"], []).append(row)
    path.write_text(json.dumps(manifest, indent=1) + "\n")
print(f"{sum(count.values()) - len(missing)} lines done. No clean take: {', '.join(missing) or 'none'}")
