"""Make the listening page's clips, raw and finished. Lines come from audition.json.

Good raw takes are kept in the takes folder, so changing the chain does not mean acting again.
Delete a take there, or give a rider and mood on the command line, to record that line again.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import chain

AIR = 0.035  # a hint of open air, far under the voice
OUT = HERE.parents[1] / "assets/voice/audition"
TAKES = Path.home() / ".local/share/kd-voice/takes"
redo = set(sys.argv[1:])

TAKES.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
studio = None
rows = []
for r in json.loads((HERE / "audition.json").read_text()):
    name = f"{r['rider']}-{r['mood']}"
    wav, note = TAKES / f"{name}.wav", TAKES / f"{name}.json"
    if name in redo or not wav.exists():
        if studio is None:
            from studio import Studio
            studio = Studio()
        best = studio.line(r["rider"], r["act"], r["text"], r["effort"], r.get("bleep", []), r.get("takes", 5), r.get("seed", 1), r.get("noises", False))[0]
        if not best.good:
            print(f"!! {name}: no clean take, skipped")
            continue
        sf.write(wav, best.audio, chain.RATE, subtype="FLOAT")
        note.write_text(json.dumps(dict(cover=best.cover, take=best.number)))
    x, _ = sf.read(wav, dtype="float32")
    done = chain.finish(x, chain.RATE, r["rider"], r["effort"], json.loads(note.read_text())["cover"], AIR)
    # Same loudness for both, so louder does not just sound better.
    chain.save(chain.level(chain.trim(x), -20 + 5 * r["effort"]), OUT / f"{name}-raw.ogg", 96)
    chain.save(done, OUT / f"{name}.ogg", 96)
    rows.append({k: r[k] for k in ("rider", "mood", "label")} | {"heading": r["heading"], "text": r.get("show", r["text"])})
    print(f"{name:18}{len(done) / chain.RATE:5.1f}s peak {20 * np.log10(np.abs(done).max()):.1f} dB")
(OUT / "list.json").write_text(json.dumps(rows, indent=1) + "\n")
