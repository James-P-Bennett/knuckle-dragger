"""Design a voice from its written description in riders.json, and keep the best attempt as its anchor clip.

  design.py bex_a bex_b bex_c

An attempt must say every word with no stray noises. Of those, the one nearest the wanted pitch wins.
All attempts stay in the designs folder, so a person can pick another by ear.
"""
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
import soxr
import torch

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import chain
from studio import Studio, _stray, _words
import difflib

ATTEMPTS = 6
OUT = Path.home() / ".local/share/kd-voice/designs"
OUT.mkdir(parents=True, exist_ok=True)
studio = Studio()
for name in sys.argv[1:]:
    r = chain.RIDERS[name]
    best = None
    for i in range(ATTEMPTS):
        torch.manual_seed(200 + i)
        x = studio.model.generate(text=f"({r['voice']}){r['sample']}", cfg_value=2.0, inference_timesteps=16).astype(np.float32)
        sf.write(OUT / f"{name}-{i + 1}.flac", x, chain.RATE)
        low = soxr.resample(x, chain.RATE, 16000)
        heard = [w for s in studio.ears.transcribe(low, word_timestamps=True)[0] for w in s.words]
        match = difflib.SequenceMatcher(None, _words(r["sample"]), _words(" ".join(w.word for w in heard))).ratio()
        stray = _stray(x, heard)
        f0, voiced, _ = librosa.pyin(low, fmin=60, fmax=500, sr=16000)
        hz = float(np.nanmedian(f0[voiced]))
        life = float(np.nanstd(12 * np.log2(f0[voiced] / hz)))  # semitones of movement, low is a flat read
        score = (match >= 0.93 and stray <= 0.15, -abs(12 * np.log2(hz / r["hz"])) + 0.5 * min(life, 4))
        print(f"{name} {i + 1}: {len(x) / chain.RATE:.1f}s words {match:.2f} stray {stray:.2f} pitch {hz:.0f} Hz, moves {life:.1f}", flush=True)
        if best is None or score > best[0]:
            best = (score, i + 1, x)
    print(f"{name}: kept {best[1]}{'' if best[0][0] else ', but none was clean'}", flush=True)
    sf.write(HERE / f"anchors/{name}.flac", best[2], chain.RATE)
