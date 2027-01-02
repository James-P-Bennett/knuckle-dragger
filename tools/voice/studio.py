"""The recording session: acts a line several times and keeps only the takes that came out clean."""
import difflib
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import soxr

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import chain

MODEL = Path(os.environ.get("KD_VOICE_HOME", Path.home() / ".local/share/kd-voice")) / "models/VoxCPM2"


@dataclass
class Take:
    number: int
    audio: np.ndarray
    cover: list  # seconds to bleep
    match: float  # 1 when every word is right
    stray: float  # seconds of noise that is not a word, which is where fake sighs and groans hide
    push: float  # how hard the voice works
    good: bool


def _words(s):
    s = re.sub(r"\b(woo+|wa+)[ \-]?hoo+\b", "woohoo", s.lower()).replace("sunny", "sonny")  # same sound, different spelling
    return re.sub(r"[^a-z' ]", "", re.sub(r"[.\-,!?]", " ", s.lower())).split()


def _push(x):
    """Screams carry their energy high, mutters carry it low."""
    p = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / chain.RATE)
    return 10 * np.log10(p[(f > 1000) & (f < 5000)].sum() / p[(f > 80) & (f < 1000)].sum())


def _stray(x, heard):
    hop = chain.RATE // 100
    r = np.sqrt(np.array([np.mean(x[i:i + hop] ** 2) for i in range(0, len(x) - hop, hop)]))
    t = np.arange(len(r)) / 100
    loud = r > r.max() * 0.08
    for w in heard:
        loud &= ~((t > w.start - 0.15) & (t < w.end + 0.15))
    return loud.sum() / 100


class Studio:
    def __init__(self):
        from faster_whisper import WhisperModel
        from voxload import load
        self.model = load(str(MODEL))
        self.ears = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=6)

    def line(self, rider, mood, text, effort, bleep=(), takes=5, seed=1, noises=False):
        """Good takes first, best first. `noises` allows sounds that are not words, for laughs and screams."""
        import torch
        hide = [w.lower() for w in bleep]
        out = []
        for i in range(takes):
            torch.manual_seed(seed + i)
            x = self.model.generate(text=f"({chain.RIDERS[rider]['style']}, {mood}){text}",
                                    reference_wav_path=str(HERE / f"anchors/{rider}.flac"),
                                    cfg_value=2.0, inference_timesteps=16).astype(np.float32)
            heard = [w for s in self.ears.transcribe(soxr.resample(x, chain.RATE, 16000), word_timestamps=True)[0] for w in s.words]
            match = difflib.SequenceMatcher(None, _words(text), _words(" ".join(w.word for w in heard))).ratio()
            cover = [(float(w.start) - 0.03, float(w.end) + 0.05) for w in heard if re.sub(r"\W", "", w.word.lower()) in hide]
            stray = _stray(x, heard)
            good = match >= 0.8 and len(cover) >= len(hide) and (noises or stray <= 0.1)
            good = good and len(x) / chain.RATE <= 1.5 + 0.75 * len(_words(text))  # dragged out reads sound wrong
            out.append(Take(i + 1, x, cover, match, stray, _push(x), good))
            t = out[-1]
            print(f"{rider} take {t.number}: {len(x) / chain.RATE:.1f}s words {match:.2f} stray {stray:.2f} push {t.push:.1f} {'ok' if good else 'rejected'}", flush=True)
        want = -10 + 11 * effort
        return sorted(out, key=lambda t: (not t.good, -round(t.match, 1), abs(t.push - want)))
