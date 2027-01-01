"""Turn a line of text and a rider into a finished clip.

  tools/voice/say vadim "tired, muttering" "Snow in my shoes." --effort 0.1 --out clip.ogg
  tools/voice/say serenity "screaming in rage" "Move, you freaking walnut!" --effort 1 --bleep freaking --out clip.ogg
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import chain
from studio import Studio

a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
a.add_argument("rider", choices=sorted(chain.RIDERS))
a.add_argument("mood")
a.add_argument("text")
a.add_argument("--effort", type=float, default=0.4, help="0 is a mutter, 1 is a full scream")
a.add_argument("--bleep", nargs="*", default=[], help="words to cover")
a.add_argument("--air", type=float, default=0.0, help="baked slope echo, only for listening outside the game")
a.add_argument("--takes", type=int, default=5)
a.add_argument("--seed", type=int, default=1)
a.add_argument("--noises", action="store_true", help="allow sounds that are not words, such as a laugh")
a.add_argument("--all", action="store_true", help="save every good take, so a person can choose")
a.add_argument("--out", type=Path, required=True)
o = a.parse_args()

good = [t for t in Studio().line(o.rider, o.mood, o.text, o.effort, o.bleep, o.takes, o.seed, o.noises) if t.good]
if not good:
    sys.exit("No take came out clean. Try another seed or a simpler line.")
o.out.parent.mkdir(parents=True, exist_ok=True)
for i, t in enumerate(good if o.all else good[:1]):
    path = o.out if i == 0 else o.out.with_stem(f"{o.out.stem}-take{t.number}")
    chain.save(chain.finish(t.audio, chain.RATE, o.rider, o.effort, t.cover, o.air), path)
    print(f"{'kept' if i == 0 else 'also'} take {t.number}: {path}")
