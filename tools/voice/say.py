"""Turn a line of text and a rider into a finished clip.

  tools/voice/say vadim "tired, muttering" "Snow in my shoes." --effort 0.1 --out clip.ogg
  tools/voice/say serenity "screaming in rage" "Move, you freaking walnut!" --effort 1 --bleep freaking --out clip.ogg

Makes several takes, throws out any where the words came out wrong, and keeps the one closest to
the effort asked for. --all also saves every take that passed, so a person can choose.
"""
import argparse
import difflib
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import chain

MODEL = Path(os.environ.get("KD_VOICE_HOME", Path.home() / ".local/share/kd-voice")) / "models/VoxCPM2"


def words(s):
    return re.sub(r"[^a-z' ]", "", re.sub(r"[.\-,!?]", " ", s.lower())).split()


def push(x):
    """How hard the voice is working: screams carry their energy high, mutters carry it low."""
    p = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / chain.RATE)
    return 10 * np.log10(p[(f > 1000) & (f < 5000)].sum() / p[(f > 80) & (f < 1000)].sum())


def save(x, path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(chain.RATE), "-ac", "1", "-i", "-",
                    "-c:a", "libopus", "-b:a", "64k", str(path)], input=x.astype(np.float32).tobytes(), check=True)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("rider", choices=sorted(chain.RIDERS))
    a.add_argument("mood")
    a.add_argument("text")
    a.add_argument("--effort", type=float, default=0.4, help="0 is a mutter, 1 is a full scream")
    a.add_argument("--bleep", nargs="*", default=[], help="words to cover")
    a.add_argument("--air", type=float, default=0.0, help="baked slope echo, only for listening outside the game")
    a.add_argument("--takes", type=int, default=4)
    a.add_argument("--seed", type=int, default=1)
    a.add_argument("--all", action="store_true")
    a.add_argument("--out", type=Path, required=True)
    o = a.parse_args()

    import torch
    from faster_whisper import WhisperModel
    from voxload import load

    model = load(str(MODEL))
    ears = WhisperModel("small.en", device="cpu", compute_type="int8")
    style = chain.RIDERS[o.rider]["style"]
    hide = [w.lower() for w in o.bleep]
    passed = []
    for i in range(o.takes):
        torch.manual_seed(o.seed + i)
        x = model.generate(text=f"({style}, {o.mood}){o.text}", reference_wav_path=str(HERE / f"anchors/{o.rider}.flac"),
                           cfg_value=2.0, inference_timesteps=16).astype(np.float32)
        heard = [w for s in ears.transcribe(soxr.resample(x, chain.RATE, 16000), word_timestamps=True)[0] for w in s.words]
        match = difflib.SequenceMatcher(None, words(o.text), words(" ".join(w.word for w in heard))).ratio()
        cover = [(float(w.start) - 0.03, float(w.end) + 0.05) for w in heard if re.sub(r"\W", "", w.word.lower()) in hide]
        ok = match >= 0.8 and len(cover) >= len(hide)
        print(f"take {i + 1}: {len(x) / chain.RATE:.1f}s words {match:.2f} push {push(x):.1f} {'ok' if ok else 'rejected'}", flush=True)
        if ok:
            passed.append((abs(push(x) - (-10 + 11 * o.effort)), i + 1, x, cover))
    if not passed:
        sys.exit("No take got the words right. Try another seed or a simpler line.")
    passed.sort(key=lambda t: t[0])
    o.out.parent.mkdir(parents=True, exist_ok=True)
    for rank, (_, n, x, cover) in enumerate(passed if o.all else passed[:1]):
        path = o.out if rank == 0 else o.out.with_stem(f"{o.out.stem}-take{n}")
        save(chain.finish(x, chain.RATE, o.rider, o.effort, cover, o.air), path)
        print(f"{'kept' if rank == 0 else 'also'} take {n}: {path}")


main()
